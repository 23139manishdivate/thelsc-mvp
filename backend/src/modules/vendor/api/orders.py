"""
Vendor Orders Endpoints

Handles order management for vendors.
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List, Optional
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel
import logging

from src.core.database import get_db
from src.shared.models import User, Vendor, Order, OrderItem
from src.shared.schemas import OrderResponse, OrderStatusUpdate, OrderItemResponse
from src.shared.timezone import get_ist_now
from src.modules.notifications.services.notification_service import NotificationService
from src.modules.vendor.dependencies import get_current_vendor, VENDOR_VALID_TRANSITIONS
from src.modules.vendor.services.order_status_service import update_vendor_order_status_service

router = APIRouter()
logger = logging.getLogger(__name__)


class BulkOrderUpdate(BaseModel):
    order_ids: List[str]
    status: str


class BulkUpdateResponse(BaseModel):
    updated_count: int
    failed_count: int
    failed_orders: List[dict]


@router.get("/orders", response_model=List[OrderResponse])
async def get_orders(
    order_date: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get orders for the vendor, filtered by date or date range."""
    query = select(Order).where(Order.vendor_id == vendor.id)
    
    if order_date:
        target_date = datetime.strptime(order_date, "%Y-%m-%d").date()
        query = query.where(func.date(Order.order_date) == target_date)
    elif start_date and end_date:
        s_date = datetime.strptime(start_date, "%Y-%m-%d").date()
        e_date = datetime.strptime(end_date, "%Y-%m-%d").date()
        query = query.where(func.date(Order.order_date) >= s_date)
        query = query.where(func.date(Order.order_date) <= e_date)
    else:
        target_date = get_ist_now().date()
        query = query.where(func.date(Order.order_date) == target_date)
    
    query = query.options(
        selectinload(Order.items).selectinload(OrderItem.menu_item),
        selectinload(Order.customer).selectinload(User.customer_profile)
    )
    
    result = await db.execute(query)
    orders = result.scalars().all()
    
    response = []
    for order in orders:
        customer = order.customer
        customer_address = order.customer_address
        
        order_items = []
        for item in order.items:
            order_items.append(OrderItemResponse(
                id=item.id,
                menu_item_id=item.menu_item_id,
                quantity=item.quantity,
                price_at_time=item.price_at_time,
                item_name=item.menu_item.item_name if item.menu_item else None
            ))
        
        response.append(OrderResponse(
            id=order.id,
            customer_id=order.customer_id,
            vendor_id=order.vendor_id,
            vendor_name=vendor.business_name,
            status=order.status,
            total_amount=order.total_amount,
            order_date=order.order_date,
            meal_type=order.meal_type,
            customer_name=customer.name if customer else None,
            customer_address=customer_address,
            items=order_items
        ))
    
    return response


@router.patch("/orders/{order_id}", response_model=OrderResponse)
async def update_order_status(
    order_id: UUID,
    update: OrderStatusUpdate,
    background_tasks: BackgroundTasks,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Update order status and notify customer."""
    order = await update_vendor_order_status_service(
        db,
        vendor=vendor,
        order_id=str(order_id),
        update=update,
        background_tasks=background_tasks,
    )
    await db.commit()
    
    customer = order.customer
    customer_address = order.customer_address
    
    order_items = []
    for item in order.items:
        order_items.append(OrderItemResponse(
            id=item.id,
            menu_item_id=item.menu_item_id,
            quantity=item.quantity,
            price_at_time=item.price_at_time,
            item_name=item.menu_item.item_name if item.menu_item else None
        ))
    
    return OrderResponse(
        id=order.id,
        customer_id=order.customer_id,
        vendor_id=order.vendor_id,
        vendor_name=vendor.business_name,
        status=order.status,
        total_amount=order.total_amount,
        order_date=order.order_date,
        meal_type=order.meal_type,
        customer_name=customer.name if customer else None,
        customer_address=customer_address,
        items=order_items,
        cancellation_reason=order.cancellation_reason,
        cancelled_by=order.cancelled_by,
        cancelled_at=order.cancelled_at
    )


@router.post("/orders/bulk-update", response_model=BulkUpdateResponse)
async def bulk_update_order_status(
    update: BulkOrderUpdate,
    background_tasks: BackgroundTasks,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Bulk update order statuses."""
    if update.status not in ('accepted', 'preparing', 'dispatched', 'delivered'):
        raise HTTPException(
            status_code=400,
            detail="Bulk update only supports 'accepted', 'preparing', 'dispatched', or 'delivered' status"
        )
    
    updated_count = 0
    failed_orders = []
    
    notification_service = NotificationService(db)
    
    for order_id in update.order_ids:
        try:
            result = await db.execute(
                select(Order)
                .where(
                    Order.id == order_id,
                    Order.vendor_id == vendor.id
                )
                .options(
                    selectinload(Order.items).selectinload(OrderItem.menu_item),
                    selectinload(Order.customer)
                )
            )
            order = result.scalar_one_or_none()
            
            if not order:
                failed_orders.append({"order_id": order_id, "reason": "Order not found"})
                continue
            
            current_status = order.status
            new_status = update.status
            
            valid_next_states = VENDOR_VALID_TRANSITIONS.get(current_status, set())
            if new_status not in valid_next_states:
                failed_orders.append({
                    "order_id": order_id,
                    "reason": f"Cannot move order from '{current_status}' to '{new_status}'"
                })
                continue
            
            order.status = new_status
            
            if new_status == 'accepted':
                await notification_service.notify_order_accepted(order, vendor, background_tasks)
            elif new_status == 'preparing':
                await notification_service.notify_order_preparing(order, vendor, background_tasks)
            elif new_status == 'dispatched':
                await notification_service.notify_order_dispatched(order, vendor, background_tasks)
            elif new_status == 'delivered':
                await notification_service.notify_order_delivered(order, vendor, background_tasks)
            
            updated_count += 1
            
        except Exception as e:
            logger.error(f"Error updating order {order_id}: {e}")
            failed_orders.append({"order_id": order_id, "reason": str(e)})
    
    await db.commit()
    
    return BulkUpdateResponse(
        updated_count=updated_count,
        failed_count=len(failed_orders),
        failed_orders=failed_orders
    )
