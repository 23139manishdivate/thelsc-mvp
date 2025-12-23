from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
from ..database import get_db
from ..models import User, Vendor, MenuItem, CustomerProfile, Order, OrderItem, VendorAvailability
from ..schemas import (
    VendorDiscoveryResponse, SetDefaultVendorRequest,
    MenuItemResponse, OrderCreate, CustomerOrderResponse,
    CustomerBillingResponse, OrderItemResponse, CustomerProfileCreate,
    VendorLockStatusResponse, VendorDiscoveryWithAvailability,
    MealAvailability, VendorAvailabilityDisplay
)
from ..services.notification_service import NotificationService
from ..utils.timezone import get_ist_now
from typing import List, Optional
from uuid import UUID
from decimal import Decimal
from datetime import datetime
import jwt

router = APIRouter(prefix="/customer", tags=["Customer"])

from ..config import SECRET_KEY, ALGORITHM

async def get_current_customer(authorization: str = Header(...), db: AsyncSession = Depends(get_db)):
    """Extract user from JWT token and verify they are a customer."""
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")
        role = payload.get("role")
        
        if role != "customer":
            raise HTTPException(status_code=403, detail="Not authorized as customer")
        
        # For SQLite, we must use the string directly as the ID column is String type
        # For PostgreSQL, the driver typically handles string-to-UUID conversion
        user_id_val = user_id
        
        result = await db.execute(
            select(User).where(User.id == user_id_val)
        )
        user = result.scalar_one_or_none()
        
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Get customer profile
        profile_result = await db.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = profile_result.scalar_one_or_none()
        
        # Auto-create profile if it doesn't exist (for backwards compatibility)
        if not profile:
            profile = CustomerProfile(
                user_id=user.id,
                current_address="Address not set"
            )
            db.add(profile)
            await db.commit()
            await db.refresh(profile)
        
        return {"user": user, "profile": profile}
    except jwt.ExpiredSignatureError:
        print("Token expired")
        raise HTTPException(status_code=401, detail="Token expired")
    except Exception as e:
        print(f"Token validation error: {str(e)}")
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")

async def get_monthly_order_count(customer_id: str, vendor_id: str, db: AsyncSession) -> int:
    """Count non-cancelled orders for a customer-vendor pair in the current month."""
    from ..utils.timezone import get_ist_now
    
    # Get current month start and end
    now = get_ist_now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    # Calculate next month start
    if now.month == 12:
        month_end = now.replace(year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        month_end = now.replace(month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0)
    
    # Define all cancellation statuses to exclude
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    # Count orders in current month (excluding all cancelled statuses)
    result = await db.execute(
        select(func.count(Order.id)).where(
            Order.customer_id == customer_id,
            Order.vendor_id == vendor_id,
            Order.status.notin_(cancelled_statuses),
            Order.order_date >= month_start,
            Order.order_date < month_end
        )
    )
    count = result.scalar()
    return count or 0

@router.post("/profile")
async def update_profile(
    profile_data: CustomerProfileCreate,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Update customer profile (address)."""
    profile = current["profile"]
    profile.current_address = profile_data.current_address
    
    await db.commit()
    await db.refresh(profile)
    
    return {"message": "Profile updated successfully"}

@router.get("/vendors", response_model=List[VendorDiscoveryWithAvailability])
async def discover_vendors(
    area: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Discovery feed: Get list of vendors with availability info.
    If area is provided, filter by service_areas.
    
    Returns availability for today and tomorrow for each vendor.
    """
    from datetime import timedelta
    
    query = select(Vendor).where(Vendor.is_active == True)
    
    if area:
        # Filter vendors whose service_areas contain the given area
        query = query.where(Vendor.service_areas.contains([area]))
    
    result = await db.execute(query)
    vendors = result.scalars().all()
    
    if not vendors:
        return []
    
    # Get today and tomorrow dates
    today = get_ist_now().date()
    tomorrow = today + timedelta(days=1)
    
    # Fetch availability records for all vendors for today and tomorrow
    vendor_ids = [v.id for v in vendors]
    
    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id.in_(vendor_ids),
            VendorAvailability.date.in_([today, tomorrow])
        )
    )
    availability_records = availability_result.scalars().all()
    
    # Build lookup: vendor_id -> date -> availability
    availability_map = {}
    for record in availability_records:
        vendor_id = str(record.vendor_id)
        if vendor_id not in availability_map:
            availability_map[vendor_id] = {}
        availability_map[vendor_id][record.date] = record
    
    # Build response with availability info
    response = []
    for vendor in vendors:
        vendor_id = str(vendor.id)
        vendor_availability = availability_map.get(vendor_id, {})
        
        # Get today's availability (default: available)
        today_record = vendor_availability.get(today)
        today_availability = MealAvailability(
            lunch=today_record.lunch_available if today_record else True,
            dinner=today_record.dinner_available if today_record else True
        )
        
        # Get tomorrow's availability (default: available)
        tomorrow_record = vendor_availability.get(tomorrow)
        tomorrow_availability = MealAvailability(
            lunch=tomorrow_record.lunch_available if tomorrow_record else True,
            dinner=tomorrow_record.dinner_available if tomorrow_record else True
        )
        
        response.append(VendorDiscoveryWithAvailability(
            id=vendor.id,
            business_name=vendor.business_name,
            address=vendor.address,
            service_areas=vendor.service_areas or [],
            is_active=vendor.is_active,
            lunch_cutoff_time=vendor.lunch_cutoff_time,
            dinner_cutoff_time=vendor.dinner_cutoff_time,
            availability=VendorAvailabilityDisplay(
                today=today_availability,
                tomorrow=tomorrow_availability
            )
        ))
    
    return response

@router.post("/set-default")
async def set_default_vendor(
    request: SetDefaultVendorRequest,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Set default vendor for the customer."""
    profile = current["profile"]
    user = current["user"]
    
    # Verify vendor exists and is active
    vendor_id_str = str(request.vendor_id)
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id_str, Vendor.is_active == True)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found or inactive")
    
    # Check if customer is changing vendor (not first-time selection)
    if profile.default_vendor_id and profile.default_vendor_id != vendor_id_str:
        # Count orders with current vendor in current month
        monthly_count = await get_monthly_order_count(
            customer_id=user.id,
            vendor_id=profile.default_vendor_id,
            db=db
        )
        
        # Require 21 orders before allowing change
        REQUIRED_ORDERS = 21
        if monthly_count < REQUIRED_ORDERS:
            orders_remaining = REQUIRED_ORDERS - monthly_count
            raise HTTPException(
                status_code=400,
                detail=f"You need {orders_remaining} more orders with your current vendor this month to change. Current progress: {monthly_count}/{REQUIRED_ORDERS} orders."
            )
    
    profile.default_vendor_id = vendor_id_str
    await db.commit()
    
    return {"message": "Default vendor set successfully", "vendor_id": str(request.vendor_id)}

@router.get("/default-vendor", response_model=Optional[VendorDiscoveryResponse])
async def get_default_vendor(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get the default vendor for the customer."""
    profile = current["profile"]
    
    if not profile.default_vendor_id:
        return None
    
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == profile.default_vendor_id)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    return vendor

@router.get("/vendor-lock-status", response_model=VendorLockStatusResponse)
async def get_vendor_lock_status(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor lock status and monthly order count."""
    profile = current["profile"]
    user = current["user"]
    
    has_default = profile.default_vendor_id is not None
    monthly_count = 0
    
    if has_default:
        monthly_count = await get_monthly_order_count(
            customer_id=user.id,
            vendor_id=profile.default_vendor_id,
            db=db
        )
    
    REQUIRED_ORDERS = 21
    is_locked = has_default and monthly_count < REQUIRED_ORDERS
    orders_remaining = max(0, REQUIRED_ORDERS - monthly_count) if has_default else 0
    
    return VendorLockStatusResponse(
        has_default_vendor=has_default,
        default_vendor_id=profile.default_vendor_id if has_default else None,
        monthly_order_count=monthly_count,
        is_locked=is_locked,
        orders_remaining=orders_remaining
    )

@router.get("/menu/{vendor_id}", response_model=List[MenuItemResponse])
async def get_vendor_menu(
    vendor_id: UUID,
    db: AsyncSession = Depends(get_db)
):
    """Get menu items for a specific vendor."""
    # Verify vendor exists
    vendor_id_str = str(vendor_id)
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id_str)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    
    # Get menu items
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
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Place a new order."""
    user = current["user"]
    
    # Verify vendor exists
    vendor_id_str = str(order_data.vendor_id)
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id_str, Vendor.is_active == True)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found or inactive")
    
    # Validate meal_type
    if order_data.meal_type not in ['lunch', 'dinner']:
        raise HTTPException(status_code=400, detail="meal_type must be 'lunch' or 'dinner'")
    
    # Check vendor availability for today's date and requested meal type
    from ..utils.timezone import get_ist_now
    today = get_ist_now().date()
    
    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor_id_str,
            VendorAvailability.date == today
        )
    )
    availability = availability_result.scalar_one_or_none()
    
    # If availability record exists, check if the meal type is available
    if availability:
        if order_data.meal_type == 'lunch' and not availability.lunch_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting lunch orders today. Please try again another day or contact the vendor."
            )
        if order_data.meal_type == 'dinner' and not availability.dinner_available:
            raise HTTPException(
                status_code=400,
                detail=f"{vendor.business_name} is not accepting dinner orders today. Please try again another day or contact the vendor."
            )
    
    # Validate cutoff time for the meal type
    cutoff_time_str = None
    if order_data.meal_type == 'lunch':
        cutoff_time_str = vendor.lunch_cutoff_time
    elif order_data.meal_type == 'dinner':
        cutoff_time_str = vendor.dinner_cutoff_time
    
    # Enforce cutoff time if set by vendor
    if not cutoff_time_str:
        raise HTTPException(
            status_code=400,
            detail=f"Vendor has not set {order_data.meal_type} ordering cutoff time. Please contact the vendor."
        )
    
    from datetime import time
    from ..utils.timezone import get_ist_now
    
    # Parse cutoff time (format: "HH:MM")
    try:
        cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(':'))
        cutoff_time = time(cutoff_hour, cutoff_minute)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=500, detail="Invalid cutoff time format")
    
    # Get current IST time
    current_time = get_ist_now()
    current_time_only = current_time.time()
    
    # Check if current time is within allowed ordering window
    if order_data.meal_type == 'lunch':
        # Lunch can be ordered after midnight (00:00) till cutoff time
        if current_time_only >= cutoff_time:
            raise HTTPException(
                status_code=400,
                detail=f"Lunch orders must be placed before {cutoff_time_str}. Current time: {current_time_only.strftime('%H:%M')}. Please try again tomorrow after midnight."
            )
    elif order_data.meal_type == 'dinner':
        # Dinner can be ordered till cutoff time
        if current_time_only >= cutoff_time:
            raise HTTPException(
                status_code=400,
                detail=f"Dinner orders must be placed before {cutoff_time_str}. Current time: {current_time_only.strftime('%H:%M')}. Ordering window has closed for today."
            )
    
    # Calculate total and gather menu items
    total_amount = Decimal(0)
    order_items_data = []
    
    for item in order_data.items:
        menu_item_result = await db.execute(
            select(MenuItem).where(
                MenuItem.id == str(item.menu_item_id),
                MenuItem.vendor_id == vendor_id_str,
                MenuItem.is_available == True
            )
        )
        menu_item = menu_item_result.scalar_one_or_none()
        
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
    
    # Create order
    # Use provided delivery address or fall back to customer's profile address
    profile = current["profile"]
    delivery_address = order_data.delivery_address if order_data.delivery_address else profile.current_address
    
    order = Order(
        customer_id=user.id,
        vendor_id=str(order_data.vendor_id),
        status='pending',
        total_amount=total_amount,
        meal_type=order_data.meal_type,
        customer_address=delivery_address  # Use determined delivery address
    )
    db.add(order)
    await db.flush()
    
    # Create order items
    for item_data in order_items_data:
        order_item = OrderItem(
            order_id=order.id,
            menu_item_id=str(item_data["menu_item_id"]),
            quantity=item_data["quantity"],
            price_at_time=item_data["price_at_time"]
        )
        db.add(order_item)
    
    # Fetch order with items before commit for notification
    await db.flush()
    result = await db.execute(
        select(Order).where(Order.id == order.id)
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
    )
    order = result.scalar_one()
    
    # Notify vendor of new order
    notification_service = NotificationService(db)
    await notification_service.notify_new_order(order, vendor, user)
    
    await db.commit()
    
    # Format response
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
    
    # Format response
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
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Cancel an order if before cutoff time and not delivered.
    
    Customer can only cancel orders with status 'pending' or 'accepted'
    and only before the vendor's cutoff time for the meal type.
    """
    user = current["user"]
    order_id_str = str(order_id)
    
    # Fetch order with vendor details
    result = await db.execute(
        select(Order).where(Order.id == order_id_str)
        .options(selectinload(Order.vendor))
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
    )
    order = result.scalar_one_or_none()
    
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    # Verify order belongs to current customer
    if order.customer_id != user.id:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this order")
    
    # Check if order is already delivered or cancelled
    if order.status == 'delivered':
        raise HTTPException(status_code=400, detail="Cannot cancel delivered order")
    
    if order.status in ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor'):
        raise HTTPException(status_code=400, detail="Order is already cancelled")
    
    # Get vendor's cutoff time based on meal type
    vendor = order.vendor
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    
    cutoff_time_str = None
    if order.meal_type == 'lunch':
        cutoff_time_str = vendor.lunch_cutoff_time
    elif order.meal_type == 'dinner':
        cutoff_time_str = vendor.dinner_cutoff_time
    
    # If no cutoff time is set, allow cancellation
    if cutoff_time_str:
        from datetime import time
        
        # Parse cutoff time (format: "HH:MM")
        try:
            cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(':'))
            cutoff_time = time(cutoff_hour, cutoff_minute)
        except (ValueError, AttributeError):
            raise HTTPException(status_code=500, detail="Invalid cutoff time format")
        
        # Get current IST time
        current_time = get_ist_now()
        current_time_only = current_time.time()
        
        # Check if current time is past cutoff
        if current_time_only >= cutoff_time:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot cancel order after {cutoff_time_str}. Cutoff time has passed."
            )
    
    # Update order status to cancelled_by_customer
    order.status = 'cancelled_by_customer'
    order.cancelled_by = user.id
    order.cancelled_at = get_ist_now()
    
    # Notify vendor of cancellation
    notification_service = NotificationService(db)
    await notification_service.notify_order_cancelled_by_customer(order, user, vendor)
    
    await db.commit()
    await db.refresh(order)
    
    # Format response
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


@router.get("/billing", response_model=CustomerBillingResponse)
async def get_billing(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get total billing (sum of all delivered orders) grouped by vendor."""
    user = current["user"]
    
    # Get only delivered orders
    orders_result = await db.execute(
        select(Order).where(
            Order.customer_id == user.id,
            Order.status == 'delivered'
        )
        .options(selectinload(Order.items).selectinload(OrderItem.menu_item))
        .options(selectinload(Order.vendor))
        .order_by(Order.order_date.desc())
    )
    orders = orders_result.scalars().all()
    
    # Group orders by vendor
    from collections import defaultdict
    vendor_orders = defaultdict(list)
    
    for order in orders:
        vendor_orders[order.vendor_id].append(order)
    
    # Format vendor groups
    vendor_groups = []
    total_due = Decimal(0)
    total_count = 0
    
    for vendor_id, vendor_order_list in vendor_orders.items():
        vendor_total = Decimal(0)
        formatted_orders = []
        vendor_name = None
        
        for order in vendor_order_list:
            if not vendor_name and order.vendor:
                vendor_name = order.vendor.business_name
            
            order_items = []
            for item in order.items:
                order_items.append(OrderItemResponse(
                    id=item.id,
                    menu_item_id=item.menu_item_id,
                    quantity=item.quantity,
                    price_at_time=item.price_at_time,
                    item_name=item.menu_item.item_name if item.menu_item else None
                ))
            
            formatted_orders.append(CustomerOrderResponse(
                id=order.id,
                vendor_id=order.vendor_id,
                vendor_name=vendor_name,
                status=order.status,
                total_amount=order.total_amount,
                order_date=order.order_date,
                meal_type=order.meal_type,
                items=order_items
            ))
            
            vendor_total += order.total_amount
            total_count += 1
        
        total_due += vendor_total
        
        from ..schemas import VendorBillingGroup
        vendor_groups.append(VendorBillingGroup(
            vendor_id=vendor_id,
            vendor_name=vendor_name or "Unknown Vendor",
            total_amount=vendor_total,
            orders=formatted_orders
        ))
    
    return CustomerBillingResponse(
        total_due=total_due,
        order_count=total_count,
        vendor_groups=vendor_groups
    )
