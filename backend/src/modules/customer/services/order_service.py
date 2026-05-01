from datetime import datetime, time, timedelta as td
from decimal import Decimal
from typing import Optional

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.shared.models import CustomerProfile, MenuItem, Order, OrderItem, User, Vendor, VendorAvailability, is_postgres
from src.shared.schemas import OrderCreate
from src.shared.timezone import get_ist_now


async def create_customer_order(
    db: AsyncSession,
    *,
    user: User,
    profile: CustomerProfile,
    order_data: OrderCreate,
    background_tasks: Optional[BackgroundTasks] = None,
) -> tuple[Order, Vendor]:
    vendor_id = order_data.vendor_id if is_postgres else str(order_data.vendor_id)

    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id, Vendor.is_active == True)
    )
    vendor = vendor_result.scalar_one_or_none()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found or inactive")

    if order_data.meal_type not in ["lunch", "dinner"]:
        raise HTTPException(status_code=400, detail="meal_type must be 'lunch' or 'dinner'")

    current_time = get_ist_now()
    current_time_only = current_time.time()
    today = current_time.date()
    lunch_cutoff_str = vendor.lunch_cutoff_time
    dinner_cutoff_str = vendor.dinner_cutoff_time
    cutoff_time_str = lunch_cutoff_str if order_data.meal_type == "lunch" else dinner_cutoff_str

    if not cutoff_time_str:
        raise HTTPException(
            status_code=400,
            detail=f"Vendor has not set {order_data.meal_type} ordering cutoff time. Please contact the vendor.",
        )

    try:
        cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(":"))
        cutoff_time = time(cutoff_hour, cutoff_minute)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=500, detail="Invalid cutoff time format")

    order_date = today
    if order_data.meal_type == "lunch":
        if current_time_only >= cutoff_time:
            if dinner_cutoff_str:
                try:
                    d_hour, d_minute = map(int, dinner_cutoff_str.split(":"))
                    dinner_cutoff = time(d_hour, d_minute)
                except (ValueError, AttributeError):
                    dinner_cutoff = None

                if dinner_cutoff and current_time_only >= dinner_cutoff:
                    order_date = today + td(days=1)
                else:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"Lunch orders must be placed before {cutoff_time_str}. Current time: "
                            f"{current_time_only.strftime('%H:%M')}. You can order lunch for tomorrow "
                            f"after the dinner cutoff ({dinner_cutoff_str})."
                        ),
                    )
            else:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Lunch orders must be placed before {cutoff_time_str}. Current time: "
                        f"{current_time_only.strftime('%H:%M')}. Please try again tomorrow."
                    ),
                )
    elif current_time_only >= cutoff_time:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Dinner orders must be placed before {cutoff_time_str}. Current time: "
                f"{current_time_only.strftime('%H:%M')}. Ordering window has closed for today."
            ),
        )

    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor_id,
            VendorAvailability.date == order_date,
        )
    )
    availability = availability_result.scalar_one_or_none()
    target_label = "today" if order_date == today else "tomorrow"

    if availability:
        if order_data.meal_type == "lunch" and not availability.lunch_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting lunch orders for {target_label}. Please try again another day or contact the vendor.",
            )
        if order_data.meal_type == "dinner" and not availability.dinner_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting dinner orders for {target_label}. Please try again another day or contact the vendor.",
            )

    item_ids = [item.menu_item_id for item in order_data.items]
    query_ids = item_ids if is_postgres else [str(item_id) for item_id in item_ids]

    try:
        menu_items_result = await db.execute(
            select(MenuItem).where(
                MenuItem.id.in_(query_ids),
                MenuItem.vendor_id == vendor_id,
                MenuItem.is_available == True,
            )
        )
        menu_items = menu_items_result.scalars().all()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Database error while fetching items: {str(exc)}") from exc

    menu_items_map = {str(item.id): item for item in menu_items}
    total_amount = Decimal(0)
    order_items_data = []

    for item in order_data.items:
        menu_item = menu_items_map.get(str(item.menu_item_id))
        if not menu_item:
            raise HTTPException(
                status_code=404,
                detail=f"Menu item {item.menu_item_id} not found or unavailable",
            )

        total_amount += menu_item.price * item.quantity
        order_items_data.append(
            {
                "menu_item_id": item.menu_item_id,
                "quantity": item.quantity,
                "price_at_time": menu_item.price,
            }
        )

    delivery_address = order_data.delivery_address if order_data.delivery_address else profile.current_address
    order = Order(
        customer_id=user.id,
        vendor_id=str(order_data.vendor_id),
        status="pending",
        total_amount=total_amount,
        meal_type=order_data.meal_type,
        customer_address=delivery_address,
        order_date=datetime.combine(order_date, time(0, 0)) if order_date != today else get_ist_now(),
    )
    db.add(order)
    await db.flush()

    for item_data in order_items_data:
        db.add(
            OrderItem(
                order_id=order.id,
                menu_item_id=str(item_data["menu_item_id"]),
                quantity=item_data["quantity"],
                price_at_time=item_data["price_at_time"],
            )
        )

    await db.flush()
    result = await db.execute(
        select(Order).where(Order.id == order.id).options(selectinload(Order.items).selectinload(OrderItem.menu_item))
    )
    order = result.scalar_one()

    try:
        from src.modules.notifications.services.notification_service import NotificationService

        notification_service = NotificationService(db)
        await notification_service.notify_new_order(order, vendor, user, background_tasks)
    except ModuleNotFoundError:
        # Allow order creation to continue in stripped-down local/test environments
        # where optional notification dependencies are unavailable.
        pass

    await db.commit()
    return order, vendor
