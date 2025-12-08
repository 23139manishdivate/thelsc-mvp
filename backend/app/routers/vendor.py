from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from ..database import get_db
from ..models import User, Vendor, MenuItem, Order, OrderItem, CustomerProfile, Notification
from ..schemas import (
    VendorProfileCreate, VendorProfileResponse,
    MenuItemCreate, MenuItemUpdate, MenuItemResponse,
    OrderResponse, OrderStatusUpdate, BillingResponse,
    OrderItemResponse, VendorCustomerResponse,
    VendorDashboardStats, KPIStats, ChartDataPoint,
    CustomerInsight, MenuMatrixItem
)
from typing import List, Optional, Dict
from datetime import datetime, date, timedelta
from uuid import UUID
import jwt

router = APIRouter(prefix="/vendor", tags=["Vendor"])

from ..config import SECRET_KEY, ALGORITHM

async def get_current_vendor(Authorization: str = Header(...), db: AsyncSession = Depends(get_db)):
    """Extract user from JWT token and verify they are a vendor."""
    try:
        token = Authorization.replace("Bearer ", "")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")
        role = payload.get("role")
        
        if role != "vendor":
            raise HTTPException(status_code=403, detail="Not authorized as vendor")
        
        # For SQLite, we must use the string directly as the ID column is String type
        user_id_val = user_id
        
        result = await db.execute(
            select(User).where(User.id == user_id_val)
        )
        user = result.scalar_one_or_none()
        
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Get vendor profile
        vendor_result = await db.execute(
            select(Vendor).where(Vendor.user_id == user.id)
        )
        vendor = vendor_result.scalar_one_or_none()
        
        # Auto-create vendor profile if it doesn't exist (for backwards compatibility)
        if not vendor:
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
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")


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
    """Update order status and notify customer."""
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
    
    # Prevent status updates on cancelled orders
    if order.status == 'cancelled':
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
    
    # Update status
    old_status = order.status
    order.status = update.status
    
    # Create notification for customer
    notification = Notification(
        user_id=order.customer_id,
        message=f"Your order status has been updated to: {update.status}",
        type='order_update'
    )
    db.add(notification)
    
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
        items=order_items
    )

@router.get("/billing", response_model=BillingResponse)
async def get_billing(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get billing summary for vendor."""
    result = await db.execute(
        select(
            func.sum(Order.total_amount).label('total'),
            func.count(Order.id).label('count')
        ).where(
            Order.vendor_id == vendor.id,
            Order.status != 'cancelled'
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

    # Calculate KPIs
    total_orders = len(orders)
    valid_orders = [o for o in orders if o.status != 'cancelled']
    cancelled_orders = [o for o in orders if o.status == 'cancelled']
    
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
            cancellation_rate=cancellation_rate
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
    
    # OPTIMIZED: Single batch query to get ALL order items for ALL menu items
    # Join with Order to filter out cancelled orders
    sales_result = await db.execute(
        select(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            OrderItem.menu_item_id.in_(menu_item_ids),
            Order.status != 'cancelled'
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


