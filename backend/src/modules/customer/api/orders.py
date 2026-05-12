"""
Customer Orders Endpoints

Handles order placement, viewing, and cancellation for customers.
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List
from uuid import UUID
from decimal import Decimal
from datetime import time, datetime

from src.core.database import get_db
from src.shared.models import User, Vendor, MenuItem, Order, OrderItem, VendorAvailability
from src.shared.schemas import (
    MenuItemResponse, OrderCreate, CustomerOrderResponse, OrderItemResponse
)
from src.shared.timezone import get_ist_now
from src.modules.notifications.services.notification_service import NotificationService
from src.modules.customer.dependencies import get_current_customer
from src.modules.customer.services.order_service import create_customer_order

router = APIRouter()


@router.get("/menu/{vendor_id}", response_model=List[MenuItemResponse])
async def get_vendor_menu(
    vendor_id: UUID,
    db: AsyncSession = Depends(get_db)
):
    """Get menu items for a specific vendor."""
    vendor_id_str = str(vendor_id)
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id_str)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    
    result = await db.execute(
        select(MenuItem).where(
            MenuItem.vendor_id == vendor_id_str,
            MenuItem.is_available == True
        )
    )
    items = result.scalars().all()
    
    return items


@router.post("/order", response_model=CustomerOrderResponse)
async def place_order(
    order_data: OrderCreate,
    background_tasks: BackgroundTasks,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Place a new order."""
    user = current["user"]
    profile = current["profile"]
    order, vendor = await create_customer_order(
        db,
        user=user,
        profile=profile,
        order_data=order_data,
        background_tasks=background_tasks,
    )

    order_items = []
    for item in order.items:
        order_items.append(OrderItemResponse(
            id=item.id,
            menu_item_id=item.menu_item_id,
            quantity=item.quantity,
            price_at_time=item.price_at_time,
            item_name=item.menu_item.item_name if item.menu_item else None
        ))

    return CustomerOrderResponse(
        id=order.id,
        vendor_id=order.vendor_id,
        vendor_name=vendor.business_name,
        customer_name=user.name,
        status=order.status,
        total_amount=order.total_amount,
        order_date=order.order_date,
        meal_type=order.meal_type,
        items=order_items
    )


@router.get("/orders", response_model=List[CustomerOrderResponse])
async def get_my_orders(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get all orders for the current customer."""
    user = current["user"]
    
    result = await db.execute(
        select(Order).where(Order.customer_id == user.id)
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
        .options(selectinload(Order.vendor))
        .order_by(Order.order_date.desc())
    )
    orders = result.scalars().all()
    
    response = []
    for order in orders:
        order_items = []
        for item in order.items:
            order_items.append(OrderItemResponse(
                id=item.id,
                menu_item_id=item.menu_item_id,
                quantity=item.quantity,
                price_at_time=item.price_at_time,
                item_name=item.menu_item.item_name if item.menu_item else None
            ))
        
        response.append(CustomerOrderResponse(
            id=order.id,
            vendor_id=order.vendor_id,
            vendor_name=order.vendor.business_name if order.vendor else None,
            customer_name=user.name,
            status=order.status,
            total_amount=order.total_amount,
            order_date=order.order_date,
            meal_type=order.meal_type,
            items=order_items
        ))
    
    return response


@router.post("/orders/{order_id}/cancel")
async def cancel_order(
    order_id: UUID,
    background_tasks: BackgroundTasks,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Cancel an order if before cutoff time and not delivered."""
    user = current["user"]
    order_id_str = str(order_id)
    
    result = await db.execute(
        select(Order).where(Order.id == order_id_str)
        .options(selectinload(Order.vendor))
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
    )
    order = result.scalar_one_or_none()
    
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    if order.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this order")
    
    if order.status == 'delivered':
        raise HTTPException(status_code=400, detail="Cannot cancel delivered order")
    
    if order.status in ('accepted', 'preparing', 'dispatched'):
        raise HTTPException(
            status_code=400, 
            detail="Cannot cancel an order that is already being processed by the vendor. Please contact the vendor directly."
        )
    
    if order.status in ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor', 'rejected', 'failed_delivery'):
        raise HTTPException(status_code=400, detail="Order is already cancelled")
    
    vendor = order.vendor
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    
    cutoff_time_str = None
    if order.meal_type == 'lunch':
        cutoff_time_str = vendor.lunch_cutoff_time
    elif order.meal_type == 'dinner':
        cutoff_time_str = vendor.dinner_cutoff_time
    
    if cutoff_time_str:
        try:
            cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(':'))
            cutoff_time = time(cutoff_hour, cutoff_minute)
        except (ValueError, AttributeError):
            raise HTTPException(status_code=500, detail="Invalid cutoff time format")
        
        current_time = get_ist_now()
        current_time_only = current_time.time()
        
        if current_time_only >= cutoff_time:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot cancel order after {cutoff_time_str}. Cutoff time has passed."
            )
    
    order.status = 'cancelled_by_customer'
    order.cancelled_by = user.id
    order.cancelled_at = get_ist_now()
    
    notification_service = NotificationService(db)
    await notification_service.notify_order_cancelled_by_customer(order, user, vendor, background_tasks)
    
    # Cross-channel: notify vendor via WhatsApp
    try:
        from src.modules.whatsapp.services.notification_bridge import notify_vendor_via_whatsapp
        await notify_vendor_via_whatsapp(db, order=order, event_type="cancelled_by_customer")
    except Exception:
        pass  # WhatsApp notification is best-effort
    
    await db.commit()
    await db.refresh(order)
    
    order_items = []
    for item in order.items:
        order_items.append(OrderItemResponse(
            id=item.id,
            menu_item_id=item.menu_item_id,
            quantity=item.quantity,
            price_at_time=item.price_at_time,
            item_name=item.menu_item.item_name if item.menu_item else None
        ))
    
    return CustomerOrderResponse(
        id=order.id,
        vendor_id=order.vendor_id,
        vendor_name=vendor.business_name,
        customer_name=user.name,
        status=order.status,
        total_amount=order.total_amount,
        order_date=order.order_date,
        meal_type=order.meal_type,
        items=order_items
    )
