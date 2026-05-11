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
    
    # SQLite stores UUIDs as String(36), so we must normalize Pydantic UUID objects
    # to strings for comparison. Without this, `Vendor.id == UUID(...)` fails silently
    # because Python `str != UUID` even when they represent the same value.
    from src.shared.models import is_postgres
    vendor_id = order_data.vendor_id if is_postgres else str(order_data.vendor_id)
    
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id, Vendor.is_active == True)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found or inactive")
    
    if order_data.meal_type not in ['lunch', 'dinner']:
        raise HTTPException(status_code=400, detail="meal_type must be 'lunch' or 'dinner'")
    
    current_time = get_ist_now()
    current_time_only = current_time.time()
    today = current_time.date()
    
    # Determine cutoff times for both meals
    lunch_cutoff_str = vendor.lunch_cutoff_time
    dinner_cutoff_str = vendor.dinner_cutoff_time
    
    cutoff_time_str = None
    if order_data.meal_type == 'lunch':
        cutoff_time_str = lunch_cutoff_str
    elif order_data.meal_type == 'dinner':
        cutoff_time_str = dinner_cutoff_str
    
    if not cutoff_time_str:
        raise HTTPException(
            status_code=400,
            detail=f"Vendor has not set {order_data.meal_type} ordering cutoff time. Please contact the vendor."
        )
    
    try:
        cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(':'))
        cutoff_time = time(cutoff_hour, cutoff_minute)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=500, detail="Invalid cutoff time format")
    
    # Determine the order date based on meal type and current time
    # Logic: 
    #   - For lunch: if before lunch cutoff → order is for today
    #                if after lunch cutoff → check if dinner cutoff has passed too
    #                if after dinner cutoff → order is for TOMORROW (next-day advance order)
    #   - For dinner: if before dinner cutoff → order is for today
    #                 if after dinner cutoff → reject (can't order dinner for next day, 
    #                   but lunch for next day is allowed)
    from datetime import timedelta as td
    
    order_date = today  # default to today
    
    if order_data.meal_type == 'lunch':
        if current_time_only >= cutoff_time:
            # Lunch cutoff has passed for today
            # Check if dinner cutoff has also passed → allow next-day lunch
            if dinner_cutoff_str:
                try:
                    d_hour, d_minute = map(int, dinner_cutoff_str.split(':'))
                    dinner_cutoff = time(d_hour, d_minute)
                except (ValueError, AttributeError):
                    dinner_cutoff = None
                
                if dinner_cutoff and current_time_only >= dinner_cutoff:
                    # After dinner cutoff → this is a next-day lunch order
                    order_date = today + td(days=1)
                else:
                    # Between lunch cutoff and dinner cutoff → lunch window closed, dinner still open
                    raise HTTPException(
                        status_code=400,
                        detail=f"Lunch orders must be placed before {cutoff_time_str}. Current time: {current_time_only.strftime('%H:%M')}. You can order lunch for tomorrow after the dinner cutoff ({dinner_cutoff_str})."
                    )
            else:
                raise HTTPException(
                    status_code=400,
                    detail=f"Lunch orders must be placed before {cutoff_time_str}. Current time: {current_time_only.strftime('%H:%M')}. Please try again tomorrow."
                )
    elif order_data.meal_type == 'dinner':
        if current_time_only >= cutoff_time:
            raise HTTPException(
                status_code=400,
                detail=f"Dinner orders must be placed before {cutoff_time_str}. Current time: {current_time_only.strftime('%H:%M')}. Ordering window has closed for today."
            )
    
    # Check availability for the TARGET order date (could be today or tomorrow)
    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor_id,
            VendorAvailability.date == order_date
        )
    )
    availability = availability_result.scalar_one_or_none()
    
    target_label = "today" if order_date == today else "tomorrow"
    
    if availability:
        if order_data.meal_type == 'lunch' and not availability.lunch_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting lunch orders for {target_label}. Please try again another day or contact the vendor."
            )
        if order_data.meal_type == 'dinner' and not availability.dinner_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting dinner orders for {target_label}. Please try again another day or contact the vendor."
            )

    
    # Batch fetch menu items to avoid N+1 queries
    item_ids = [item.menu_item_id for item in order_data.items]
    
    # Handle DB-specific UUID requirements
    # SQLite uses String(36) for UUIDs, requiring string conversion
    # Postgres uses native UUID, requiring UUID objects
    if not is_postgres:
        query_ids = [str(items_id) for items_id in item_ids]
    else:
        query_ids = item_ids

    try:
        # Fetch all requested items in one query
        menu_items_result = await db.execute(
            select(MenuItem).where(
                MenuItem.id.in_(query_ids),
                MenuItem.vendor_id == vendor_id,
                MenuItem.is_available == True
            )
        )
        menu_items = menu_items_result.scalars().all()
    except Exception as e:
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Error fetching menu items: {e} | Type: {type(e)} | Query IDs: {query_ids}")
        raise HTTPException(status_code=500, detail=f"Database error while fetching items: {str(e)}")
    
    # Create lookup map for validation
    # Normalize keys to strings for consistent lookup (avoids UUID vs string mismatch
    # between SQLite string IDs and Pydantic UUID objects)
    menu_items_map = {str(item.id): item for item in menu_items}
    
    total_amount = Decimal(0)
    order_items_data = []
    
    for item in order_data.items:
        menu_item = menu_items_map.get(str(item.menu_item_id))
        
        if not menu_item:
            raise HTTPException(
                status_code=404,
                detail=f"Menu item {item.menu_item_id} not found or unavailable"
            )
        
        item_total = menu_item.price * item.quantity
        total_amount += item_total
        
        order_items_data.append({
            "menu_item_id": item.menu_item_id,
            "quantity": item.quantity,
            "price_at_time": menu_item.price,
            "menu_item": menu_item
        })
    
    profile = current["profile"]
    delivery_address = order_data.delivery_address if order_data.delivery_address else profile.current_address
    
    order = Order(
        customer_id=user.id,
        vendor_id=str(order_data.vendor_id),
        status='pending',
        total_amount=total_amount,
        meal_type=order_data.meal_type,
        customer_address=delivery_address,
        # Use the computed order_date (could be today or tomorrow for next-day lunch orders)
        order_date=datetime.combine(order_date, time(0, 0)) if order_date != today else get_ist_now()
    )
    db.add(order)
    await db.flush()
    
    for item_data in order_items_data:
        order_item = OrderItem(
            order_id=order.id,
            menu_item_id=str(item_data["menu_item_id"]),
            quantity=item_data["quantity"],
            price_at_time=item_data["price_at_time"]
        )
        db.add(order_item)
    
    await db.flush()
    result = await db.execute(
        select(Order).where(Order.id == order.id)
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
    )
    order = result.scalar_one()
    
    notification_service = NotificationService(db)
    await notification_service.notify_new_order(order, vendor, user, background_tasks)
    
    await db.commit()
    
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
