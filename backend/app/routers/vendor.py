from fastapi import APIRouter, Depends, HTTPException, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, desc
from sqlalchemy.orm import selectinload
from ..database import get_db
from ..models import User, Vendor, MenuItem, Order, OrderItem, CustomerProfile, Notification, VendorAvailability
from ..schemas import (
    VendorProfileCreate, VendorProfileResponse,
    MenuItemCreate, MenuItemUpdate, MenuItemResponse,
    OrderResponse, OrderStatusUpdate, BillingResponse,
    OrderItemResponse, VendorCustomerResponse,
    VendorDashboardStats, KPIStats, ChartDataPoint,
    CustomerInsight, MenuMatrixItem,
    VendorAvailabilityCreate, VendorAvailabilityResponse,
    AvailabilityChangeResponse, VendorCustomerDirectoryItem
)
from ..services.notification_service import NotificationService
from ..utils.timezone import get_ist_now
from ..utils.auth import get_current_user  # Use shared auth function
from typing import List, Optional, Dict
from datetime import datetime, date, timedelta
from uuid import UUID
import logging

router = APIRouter(prefix="/vendor", tags=["Vendor"])
logger = logging.getLogger(__name__)

# Valid order state transitions for vendors
VENDOR_VALID_TRANSITIONS = {
    'pending': {'accepted', 'cancelled_by_vendor'},
    'accepted': {'delivered', 'cancelled_by_vendor'},
}

async def get_current_vendor(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Vendor:
    """Get the current vendor from the authenticated user.
    
    Uses the shared get_current_user function which supports both:
    - Clerk RS256 JWT tokens
    - Legacy HS256 JWT tokens
    
    Args:
        user: The authenticated user (from get_current_user dependency).
        db: Database session.
        
    Returns:
        Vendor: The vendor profile for the authenticated user.
        
    Raises:
        HTTPException: 403 if user is not a vendor.
        HTTPException: 404 if vendor profile not found.
    """
    # Check if user is a vendor
    if user.role != "vendor":
        raise HTTPException(
            status_code=403, 
            detail="Not authorized as vendor. Your account is registered as a customer."
        )
    
    # Get vendor profile
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.user_id == user.id)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    # Auto-create vendor profile if it doesn't exist (for backwards compatibility)
    if not vendor:
        logger.info(f"Auto-creating vendor profile for user {user.id}")
        vendor = Vendor(
            user_id=user.id,
            business_name=user.name,  # Use user's name as default business name
            address="Address not set",
            service_areas=[],
            is_active=False  # Inactive until profile is completed
        )
        db.add(vendor)
        await db.commit()
        await db.refresh(vendor)
    
    return vendor


@router.post("/profile", response_model=VendorProfileResponse)
async def update_profile(
    profile: VendorProfileCreate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Update vendor profile (kitchen details)."""
    vendor.business_name = profile.business_name
    vendor.address = profile.address
    vendor.service_areas = profile.service_areas
    vendor.lunch_cutoff_time = profile.lunch_cutoff_time
    vendor.dinner_cutoff_time = profile.dinner_cutoff_time
    vendor.is_active = True  # Activate vendor once profile is complete
    
    await db.commit()
    await db.refresh(vendor)
    
    return vendor

@router.get("/profile", response_model=VendorProfileResponse)
async def get_profile(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor profile."""
    return vendor

@router.post("/menu", response_model=MenuItemResponse)
async def add_menu_item(
    item: MenuItemCreate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Add a new menu item."""
    menu_item = MenuItem(
        vendor_id=vendor.id,
        item_name=item.item_name,
        price=item.price,
        description=item.description,
        is_available=item.is_available
    )
    db.add(menu_item)
    await db.commit()
    await db.refresh(menu_item)
    
    return menu_item

@router.get("/menu", response_model=List[MenuItemResponse])
async def get_menu(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get all menu items for this vendor."""
    result = await db.execute(
        select(MenuItem).where(MenuItem.vendor_id == vendor.id)
    )
    items = result.scalars().all()
    return items

@router.patch("/menu/{item_id}", response_model=MenuItemResponse)
async def update_menu_item(
    item_id: UUID,
    item: MenuItemUpdate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Update a menu item."""
    item_id_str = str(item_id)
    result = await db.execute(
        select(MenuItem).where(
            MenuItem.id == item_id_str,
            MenuItem.vendor_id == vendor.id
        )
    )
    menu_item = result.scalar_one_or_none()
    
    if not menu_item:
        raise HTTPException(status_code=404, detail="Menu item not found")
    
    # Update only provided fields
    if item.item_name is not None:
        menu_item.item_name = item.item_name
    if item.price is not None:
        menu_item.price = item.price
    if item.description is not None:
        menu_item.description = item.description
    if item.is_available is not None:
        menu_item.is_available = item.is_available
    
    await db.commit()
    await db.refresh(menu_item)
    
    return menu_item

@router.get("/orders", response_model=List[OrderResponse])
async def get_orders(
    order_date: Optional[str] = None,  # Format: YYYY-MM-DD
    start_date: Optional[str] = None,  # Format: YYYY-MM-DD
    end_date: Optional[str] = None,    # Format: YYYY-MM-DD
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
        # Use date objects directly for comparison
        query = query.where(func.date(Order.order_date) >= s_date)
        query = query.where(func.date(Order.order_date) <= e_date)
    else:
        # Default to today if no params provided (use IST timezone)
        from ..utils.timezone import get_ist_now
        target_date = get_ist_now().date()
        query = query.where(func.date(Order.order_date) == target_date)
    
    # Eager load items, menu items, customer, and customer profile
    query = query.options(
        selectinload(Order.items).selectinload(OrderItem.menu_item),
        selectinload(Order.customer).selectinload(User.customer_profile)
    )
    
    result = await db.execute(query)
    orders = result.scalars().all()
    
    # Format response
    response = []
    for order in orders:
        customer = order.customer
        # Use the delivery address from the order, not the customer profile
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
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Update order status and notify customer.
    
    Valid transitions for vendors:
    - pending -> accepted, cancelled_by_vendor
    - accepted -> delivered, cancelled_by_vendor
    
    When cancelling (status='cancelled_by_vendor'), cancellation_reason is required.
    """
    order_id_str = str(order_id)
    
    # Get the order with eager loading
    result = await db.execute(
        select(Order)
        .where(
            Order.id == order_id_str,
            Order.vendor_id == vendor.id
        )
        .options(
            selectinload(Order.items).selectinload(OrderItem.menu_item),
            selectinload(Order.customer).selectinload(User.customer_profile)
        )
    )
    order = result.scalar_one_or_none()
    
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    # Prevent status updates on cancelled orders (both types)
    if order.status in ('cancelled_by_customer', 'cancelled_by_vendor', 'cancelled'):
        raise HTTPException(
            status_code=400, 
            detail="Cannot update status of a cancelled order"
        )
    
    # Prevent status updates on delivered orders
    if order.status == 'delivered':
        raise HTTPException(
            status_code=400,
            detail="Cannot update status of a delivered order"
        )
    
    # Validate state transition
    current_status = order.status
    new_status = update.status
    
    # Map legacy 'cancelled' to 'cancelled_by_vendor' for backwards compatibility
    if new_status == 'cancelled':
        new_status = 'cancelled_by_vendor'
    
    valid_next_states = VENDOR_VALID_TRANSITIONS.get(current_status, set())
    if new_status not in valid_next_states:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status transition from '{current_status}' to '{new_status}'. Valid transitions: {valid_next_states}"
        )
    
    # Require cancellation reason when vendor cancels
    if new_status == 'cancelled_by_vendor':
        if not update.cancellation_reason:
            raise HTTPException(
                status_code=400,
                detail="cancellation_reason is required when cancelling an order"
            )
    
    # Get vendor user for notification service
    vendor_user_result = await db.execute(
        select(User).where(User.id == vendor.user_id)
    )
    vendor_user = vendor_user_result.scalar_one_or_none()
    
    # Update order status
    old_status = order.status
    order.status = new_status
    
    # Set cancellation fields if cancelling
    if new_status == 'cancelled_by_vendor':
        order.cancellation_reason = update.cancellation_reason
        order.cancelled_by = vendor.user_id
        order.cancelled_at = get_ist_now()
    
    # Create notification using the centralized service
    notification_service = NotificationService(db)
    
    if new_status == 'accepted':
        await notification_service.notify_order_accepted(order, vendor)
    elif new_status == 'delivered':
        await notification_service.notify_order_delivered(order, vendor)
    elif new_status == 'cancelled_by_vendor':
        await notification_service.notify_order_cancelled_by_vendor(
            order, vendor, update.cancellation_reason
        )
    
    await db.commit()
    await db.refresh(order)
    
    # Format response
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


from pydantic import BaseModel


class BulkOrderUpdate(BaseModel):
    """Schema for bulk order status update."""
    order_ids: List[str]
    status: str  # 'accepted' or 'delivered'


class BulkUpdateResponse(BaseModel):
    """Response for bulk order update."""
    updated_count: int
    failed_count: int
    failed_orders: List[dict]  # List of {order_id, reason}


@router.post("/orders/bulk-update", response_model=BulkUpdateResponse)
async def bulk_update_order_status(
    update: BulkOrderUpdate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Bulk update order statuses.
    
    Supports:
    - pending -> accepted (Accept All)
    - accepted -> delivered (Deliver All)
    
    Returns count of successful and failed updates.
    """
    if update.status not in ('accepted', 'delivered'):
        raise HTTPException(
            status_code=400,
            detail="Bulk update only supports 'accepted' or 'delivered' status"
        )
    
    updated_count = 0
    failed_orders = []
    
    # Get vendor user for notifications
    vendor_user_result = await db.execute(
        select(User).where(User.id == vendor.user_id)
    )
    vendor_user = vendor_user_result.scalar_one_or_none()
    
    notification_service = NotificationService(db)
    
    for order_id in update.order_ids:
        try:
            # Get the order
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
            
            # Validate transition
            current_status = order.status
            new_status = update.status
            
            # Check valid transitions
            if new_status == 'accepted' and current_status != 'pending':
                failed_orders.append({
                    "order_id": order_id, 
                    "reason": f"Cannot accept order with status '{current_status}'"
                })
                continue
            
            if new_status == 'delivered' and current_status != 'accepted':
                failed_orders.append({
                    "order_id": order_id, 
                    "reason": f"Cannot deliver order with status '{current_status}'"
                })
                continue
            
            # Update status
            order.status = new_status
            
            # Send notification
            if new_status == 'accepted':
                await notification_service.notify_order_accepted(order, vendor)
            elif new_status == 'delivered':
                await notification_service.notify_order_delivered(order, vendor)
            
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


@router.get("/billing", response_model=BillingResponse)
async def get_billing(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get billing summary for vendor."""
    # Define all cancellation statuses to exclude
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    result = await db.execute(
        select(
            func.sum(Order.total_amount).label('total'),
            func.count(Order.id).label('count')
        ).where(
            Order.vendor_id == vendor.id,
            Order.status.notin_(cancelled_statuses)
        )
    )
    row = result.one()
    
    return BillingResponse(
        total_revenue=row.total or 0,
        order_count=row.count or 0
    )

@router.get("/customers", response_model=List[VendorCustomerResponse])
async def get_my_customers(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get all customers who have set this vendor as their default.
    
    OPTIMIZED: Uses batch aggregation query instead of N+1 queries.
    """
    from collections import defaultdict
    
    # Query customer profiles where default_vendor_id matches this vendor
    result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    customer_profiles = result.scalars().all()
    
    if not customer_profiles:
        return []
    
    # Extract customer IDs for batch query
    customer_ids = [p.user_id for p in customer_profiles if p.user]
    
    if not customer_ids:
        return []
    
    # OPTIMIZED: Single aggregation query for ALL customers at once
    billing_result = await db.execute(
        select(
            Order.customer_id,
            func.sum(Order.total_amount).label('total'),
            func.count(Order.id).label('count')
        )
        .where(
            Order.customer_id.in_(customer_ids),
            Order.vendor_id == vendor.id,
            Order.status == 'delivered'
        )
        .group_by(Order.customer_id)
    )
    billing_rows = billing_result.all()
    
    # Create lookup dict for billing data
    billing_by_customer = {
        row.customer_id: {"total": row.total or 0, "count": row.count or 0}
        for row in billing_rows
    }
    
    # Build response
    response = []
    for profile in customer_profiles:
        if not profile.user:
            continue
        
        # Get billing data from pre-computed dict (O(1) lookup)
        billing = billing_by_customer.get(
            profile.user_id, 
            {"total": 0, "count": 0}
        )
        
        response.append(VendorCustomerResponse(
            customer_id=profile.user_id,
            customer_name=profile.user.name,
            customer_address=profile.current_address,
            total_billing=billing["total"],
            order_count=billing["count"]
        ))
    
    return response
    
@router.get("/customers/directory", response_model=List[VendorCustomerDirectoryItem])
async def get_customer_directory(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get a comprehensive directory of all customers who have ever ordered.
    
    Includes:
    - Subscribers (default vendor = this vendor)
    - Guests (one-time or sparse orderers)
    """
    # Query to aggregate all customer data
    query = (
        select(
            Order.customer_id,
            User.name,
            User.phone,
            func.sum(Order.total_amount).label('total_billing'),
            func.count(Order.id).label('order_count'),
            func.max(Order.order_date).label('last_order_date'),
            CustomerProfile.default_vendor_id
        )
        .join(User, Order.customer_id == User.id)
        .outerjoin(CustomerProfile, User.id == CustomerProfile.user_id)
        .where(Order.vendor_id == vendor.id)
        .group_by(Order.customer_id, User.name, User.phone, CustomerProfile.default_vendor_id)
    )
    
    result = await db.execute(query)
    rows = result.all()
    
    directory = []
    for row in rows:
        is_subscriber = str(row.default_vendor_id) == str(vendor.id) if row.default_vendor_id else False
        
        directory.append(VendorCustomerDirectoryItem(
            customer_id=row.customer_id,
            customer_name=row.name,
            customer_phone=row.phone,
            total_billing=row.total_billing or 0,
            order_count=row.order_count or 0,
            last_order_date=row.last_order_date,
            is_subscriber=is_subscriber
        ))
        
    # Sort by last order date desc
    directory.sort(key=lambda x: x.last_order_date or datetime.min, reverse=True)
    
    return directory

@router.get("/customers/{customer_id}/orders", response_model=List[OrderResponse])
async def get_customer_orders(
    customer_id: UUID,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get full order history for a specific customer."""
    customer_id_str = str(customer_id)
    
    query = (
        select(Order)
        .where(
            Order.vendor_id == vendor.id,
            Order.customer_id == customer_id_str
        )
        .options(
            selectinload(Order.items).selectinload(OrderItem.menu_item),
            selectinload(Order.customer).selectinload(User.customer_profile)
        )
        .order_by(desc(Order.order_date))
    )
    
    result = await db.execute(query)
    orders = result.scalars().all()
    
    # Format response (reuse logic from get_orders)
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
        ))
    
    return response

@router.get("/stats", response_model=VendorDashboardStats)
async def get_vendor_stats(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get comprehensive stats for vendor dashboard."""
    # Determine date range
    if start_date and end_date:
        s_date = datetime.strptime(start_date, "%Y-%m-%d").date()
        e_date = datetime.strptime(end_date, "%Y-%m-%d").date()
    else:
        # Default to last 30 days (use IST timezone)
        from ..utils.timezone import get_ist_now
        e_date = get_ist_now().date()
        s_date = e_date - timedelta(days=30)

    # Base query for orders in range
    query = select(Order).where(
        Order.vendor_id == vendor.id,
        func.date(Order.order_date) >= s_date,
        func.date(Order.order_date) <= e_date
    )
    result = await db.execute(query)
    orders = result.scalars().all()

    # Calculate KPIs - include all cancellation statuses
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    total_orders = len(orders)
    valid_orders = [o for o in orders if o.status not in cancelled_statuses]
    cancelled_orders = [o for o in orders if o.status in cancelled_statuses]
    
    total_revenue = sum(o.total_amount for o in valid_orders)
    avg_order_value = total_revenue / len(valid_orders) if valid_orders else 0
    cancellation_rate = (len(cancelled_orders) / total_orders * 100) if total_orders else 0

    # Revenue Trend (Group by Day)
    revenue_map = {}
    current = s_date
    while current <= e_date:
        revenue_map[current.strftime("%Y-%m-%d")] = 0
        current += timedelta(days=1)
    
    for o in valid_orders:
        d_str = o.order_date.strftime("%Y-%m-%d")
        if d_str in revenue_map:
            revenue_map[d_str] += float(o.total_amount)
            
    revenue_trend = [
        ChartDataPoint(name=d, value=v) 
        for d, v in revenue_map.items()
    ]

    # Order Status Distribution
    status_counts = {}
    for o in orders:
        status_counts[o.status] = status_counts.get(o.status, 0) + 1
    
    status_dist = [
        ChartDataPoint(name=s, value=c)
        for s, c in status_counts.items()
    ]

    # Meal Type Distribution
    meal_counts = {}
    for o in valid_orders:
        meal_counts[o.meal_type] = meal_counts.get(o.meal_type, 0) + 1
        
    meal_dist = [
        ChartDataPoint(name=m, value=c)
        for m, c in meal_counts.items()
    ]

    return VendorDashboardStats(
        kpi=KPIStats(
            total_revenue=total_revenue,
            total_orders=total_orders,
            avg_order_value=avg_order_value,
            cancellation_rate=cancellation_rate,
            revenue_growth=0.0,  # TODO: Calculate from previous period comparison
            orders_growth=0.0    # TODO: Calculate from previous period comparison
        ),
        revenue_trend=revenue_trend,
        order_status_distribution=status_dist,
        meal_type_distribution=meal_dist
    )

@router.get("/analytics/customers", response_model=List[CustomerInsight])
async def get_customer_insights(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get deep insights into customer behavior.
    
    OPTIMIZED: Uses batch queries instead of N+1 queries.
    """
    from ..utils.timezone import get_ist_now
    from collections import defaultdict
    
    # Get all customers who have set this vendor as default
    result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    profiles = result.scalars().all()
    
    if not profiles:
        return []
    
    # Extract customer IDs for batch query
    customer_ids = [p.user_id for p in profiles if p.user]
    
    if not customer_ids:
        return []
    
    # OPTIMIZED: Single batch query to get ALL orders for ALL customers
    orders_result = await db.execute(
        select(Order)
        .where(
            Order.customer_id.in_(customer_ids),
            Order.vendor_id == vendor.id
        )
        .order_by(Order.customer_id, Order.order_date.desc())
    )
    all_orders = orders_result.scalars().all()
    
    # Group orders by customer_id in memory (much faster than N queries)
    orders_by_customer = defaultdict(list)
    for order in all_orders:
        orders_by_customer[order.customer_id].append(order)
    
    # Build insights
    insights = []
    today = get_ist_now().date()
    
    for profile in profiles:
        if not profile.user:
            continue
        
        # Get orders from pre-fetched data (O(1) lookup)
        orders = orders_by_customer.get(profile.user_id, [])
        
        total_orders = len(orders)
        valid_orders = [o for o in orders if o.status == 'delivered']
        total_spend = sum(o.total_amount for o in valid_orders)
        
        # Orders are already sorted by date desc, so first one is most recent
        last_order_date = orders[0].order_date if orders else None
        days_since = (today - last_order_date.date()).days if last_order_date else 999
        
        # Determine Loyalty Tier
        if total_orders > 50:
            tier = 'Gold'
        elif total_orders > 20:
            tier = 'Silver'
        else:
            tier = 'Bronze'
            
        # Determine Status
        if days_since < 3:
            status = 'Active'
        elif days_since < 7:
            status = 'At Risk'
        else:
            status = 'Inactive'
            
        insights.append(CustomerInsight(
            customer_id=profile.user_id,
            name=profile.user.name,
            phone=profile.user.phone,
            total_orders=total_orders,
            total_spend=total_spend,
            last_order_date=last_order_date,
            days_since_last_order=days_since,
            loyalty_tier=tier,
            status=status
        ))
        
    return insights

@router.get("/analytics/menu", response_model=List[MenuMatrixItem])
async def get_menu_matrix(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get menu performance matrix data.
    
    OPTIMIZED: Uses batch query with aggregation instead of N+1 queries.
    """
    from collections import defaultdict
    
    # Get all menu items
    items_result = await db.execute(
        select(MenuItem).where(MenuItem.vendor_id == vendor.id)
    )
    menu_items = items_result.scalars().all()
    
    if not menu_items:
        return []
    
    # Extract menu item IDs for batch query
    menu_item_ids = [item.id for item in menu_items]
    
    # Define all cancellation statuses to exclude
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    # OPTIMIZED: Single batch query to get ALL order items for ALL menu items
    # Join with Order to filter out cancelled orders
    sales_result = await db.execute(
        select(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            OrderItem.menu_item_id.in_(menu_item_ids),
            Order.status.notin_(cancelled_statuses)
        )
    )
    all_sales = sales_result.scalars().all()
    
    # Aggregate sales data by menu_item_id in memory
    sales_by_item = defaultdict(lambda: {"quantity": 0, "revenue": 0})
    for sale in all_sales:
        sales_by_item[sale.menu_item_id]["quantity"] += sale.quantity
        sales_by_item[sale.menu_item_id]["revenue"] += float(sale.price_at_time * sale.quantity)
    
    # Build matrix
    matrix = []
    
    for item in menu_items:
        # Get aggregated data from pre-computed dict (O(1) lookup)
        item_sales = sales_by_item.get(item.id, {"quantity": 0, "revenue": 0})
        quantity_sold = item_sales["quantity"]
        revenue = item_sales["revenue"]
        
        # Determine Quadrant (Simplified)
        is_high_sales = quantity_sold > 20 
        is_high_price = float(item.price) > 150
        
        if is_high_sales and is_high_price:
            quadrant = 'Star'
        elif is_high_sales and not is_high_price:
            quadrant = 'Cash Cow'
        elif not is_high_sales and is_high_price:
            quadrant = 'Puzzle'
        else:
            quadrant = 'Dog'
            
        matrix.append(MenuMatrixItem(
            id=item.id,
            name=item.item_name,
            price=item.price,
            quantity_sold=quantity_sold,
            total_revenue=revenue,
            quadrant=quadrant
        ))
        
    return matrix


# ==================== VENDOR AVAILABILITY ENDPOINTS ====================

@router.post("/availability", response_model=AvailabilityChangeResponse)
async def set_availability(
    availability_data: VendorAvailabilityCreate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Set vendor availability for a specific date.
    
    When marking unavailable, the system will:
    1. Create/update the availability record
    2. Find affected orders (pending/accepted for that date and meal type)
    3. Notify affected customers
    4. Return affected order IDs
    """
    from ..utils.timezone import get_ist_now
    
    # Validate date is not in the past
    today = get_ist_now().date()
    if availability_data.date < today:
        raise HTTPException(
            status_code=400,
            detail="Cannot set availability for past dates"
        )
    
    # Check if availability record exists for this date
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date == availability_data.date
        )
    )
    existing = result.scalar_one_or_none()
    
    if existing:
        # Track what changed to know which meals are newly unavailable
        lunch_became_unavailable = existing.lunch_available and not availability_data.lunch_available
        dinner_became_unavailable = existing.dinner_available and not availability_data.dinner_available
        
        # Update existing record
        existing.lunch_available = availability_data.lunch_available
        existing.dinner_available = availability_data.dinner_available
        existing.updated_at = get_ist_now()
        availability = existing
    else:
        # Create new record
        availability = VendorAvailability(
            vendor_id=vendor.id,
            date=availability_data.date,
            lunch_available=availability_data.lunch_available,
            dinner_available=availability_data.dinner_available
        )
        db.add(availability)
        
        # Track what's being marked unavailable
        lunch_became_unavailable = not availability_data.lunch_available
        dinner_became_unavailable = not availability_data.dinner_available
    
    await db.flush()
    await db.refresh(availability)
    
    # Find affected orders and notify customers
    affected_order_ids = []
    notifications_sent = 0
    
    # Determine which meal types are affected
    affected_meals = []
    if lunch_became_unavailable:
        affected_meals.append('lunch')
    if dinner_became_unavailable:
        affected_meals.append('dinner')
    
    if affected_meals:
        # Find orders that are affected (pending or accepted, matching date and meal type)
        orders_query = select(Order).where(
            Order.vendor_id == vendor.id,
            Order.status.in_(['pending', 'accepted']),
            func.date(Order.order_date) == availability_data.date,
            Order.meal_type.in_(affected_meals)
        ).options(selectinload(Order.customer))
        
        orders_result = await db.execute(orders_query)
        affected_orders = orders_result.scalars().all()
        
        # Group orders by customer for bulk notification
        from collections import defaultdict
        customer_orders = defaultdict(list)
        
        for order in affected_orders:
            affected_order_ids.append(str(order.id))
            customer_orders[order.customer_id].append(order)
        
        # Notify each affected customer
        notification_service = NotificationService(db)
        
        for customer_id, orders in customer_orders.items():
            # Determine affected meal type for this customer
            meal_types = set(o.meal_type for o in orders)
            if len(meal_types) == 2:
                affected_meal = 'full_day'
            else:
                affected_meal = list(meal_types)[0]
            
            order_ids_for_customer = [str(o.id) for o in orders]
            
            notification = await notification_service.notify_vendor_unavailable(
                customer_id=str(customer_id),
                vendor=vendor,
                affected_date=availability_data.date.isoformat(),
                affected_meal=affected_meal,
                affected_order_ids=order_ids_for_customer
            )
            
            if notification:
                notifications_sent += 1
    
    await db.commit()
    await db.refresh(availability)
    
    return AvailabilityChangeResponse(
        availability=VendorAvailabilityResponse(
            id=availability.id,
            vendor_id=availability.vendor_id,
            date=availability.date,
            lunch_available=availability.lunch_available,
            dinner_available=availability.dinner_available,
            created_at=availability.created_at,
            updated_at=availability.updated_at
        ),
        affected_order_count=len(affected_order_ids),
        affected_order_ids=affected_order_ids,
        notifications_sent=notifications_sent
    )


@router.get("/availability", response_model=list[VendorAvailabilityResponse])
async def get_availability(
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor availability records for a date range.
    
    If no dates provided, returns availability for the next 30 days.
    Note: Dates without records are considered fully available.
    """
    from ..utils.timezone import get_ist_now
    
    # Default to next 30 days if no range specified
    if start_date:
        s_date = datetime.strptime(start_date, "%Y-%m-%d").date()
    else:
        s_date = get_ist_now().date()
    
    if end_date:
        e_date = datetime.strptime(end_date, "%Y-%m-%d").date()
    else:
        e_date = s_date + timedelta(days=30)
    
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date >= s_date,
            VendorAvailability.date <= e_date
        ).order_by(VendorAvailability.date)
    )
    records = result.scalars().all()
    
    return [
        VendorAvailabilityResponse(
            id=r.id,
            vendor_id=r.vendor_id,
            date=r.date,
            lunch_available=r.lunch_available,
            dinner_available=r.dinner_available,
            created_at=r.created_at,
            updated_at=r.updated_at
        )
        for r in records
    ]


@router.delete("/availability/{date_str}")
async def reset_availability(
    date_str: str,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Reset availability for a date (make fully available).
    
    This deletes the availability record, meaning the vendor
    will be available for both lunch and dinner on that date.
    """
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format. Use YYYY-MM-DD"
        )
    
    # Validate date is not in the past
    from ..utils.timezone import get_ist_now
    today = get_ist_now().date()
    if target_date < today:
        raise HTTPException(
            status_code=400,
            detail="Cannot modify availability for past dates"
        )
    
    # Find and delete the record
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date == target_date
        )
    )
    record = result.scalar_one_or_none()
    
    if not record:
        # No record means already available - that's fine
        return {"message": f"Availability reset for {date_str} (was already available)"}
    
    await db.delete(record)
    await db.commit()
    
    return {"message": f"Availability reset for {date_str}. You are now available for both meals."}


@router.get("/notification-stats")
async def get_notification_stats(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get notification statistics for vendor's customers.
    
    Shows how many customers have push notifications enabled.
    """
    from ..models import PushSubscription
    
    # Get all customers who have this vendor as default
    customer_result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    customers = customer_result.scalars().all()
    
    total_customers = len(customers)
    customer_ids = [c.user_id for c in customers if c.user]
    
    if not customer_ids:
        return {
            "total_customers": 0,
            "notifications_enabled": 0,
            "notifications_disabled": 0,
            "enable_rate": 0
        }
    
    # Count customers with push subscriptions
    subscription_result = await db.execute(
        select(func.count(func.distinct(PushSubscription.user_id)))
        .where(PushSubscription.user_id.in_(customer_ids))
    )
    customers_with_notifications = subscription_result.scalar() or 0
    
    notifications_disabled = total_customers - customers_with_notifications
    enable_rate = round((customers_with_notifications / total_customers * 100), 1) if total_customers > 0 else 0
    
    return {
        "total_customers": total_customers,
        "notifications_enabled": customers_with_notifications,
        "notifications_disabled": notifications_disabled,
        "enable_rate": enable_rate
    }
