"""
Vendor Analytics Endpoints

Handles analytics and statistics for vendors.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List, Optional
from collections import defaultdict
from datetime import datetime, timedelta

from src.core.database import get_db
from src.shared.models import Vendor, Order, OrderItem, MenuItem, CustomerProfile
from src.shared.schemas import (
    VendorDashboardStats, KPIStats, ChartDataPoint,
    CustomerInsight, MenuMatrixItem
)
from src.shared.timezone import get_ist_now
from src.modules.vendor.dependencies import get_current_vendor

router = APIRouter()


@router.get("/stats", response_model=VendorDashboardStats)
async def get_vendor_stats(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get comprehensive stats for vendor dashboard."""
    if start_date and end_date:
        s_date = datetime.strptime(start_date, "%Y-%m-%d").date()
        e_date = datetime.strptime(end_date, "%Y-%m-%d").date()
    else:
        e_date = get_ist_now().date()
        s_date = e_date - timedelta(days=30)

    query = select(Order).where(
        Order.vendor_id == vendor.id,
        func.date(Order.order_date) >= s_date,
        func.date(Order.order_date) <= e_date
    )
    result = await db.execute(query)
    orders = result.scalars().all()

    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    total_orders = len(orders)
    # Revenue should ONLY count delivered orders, not pending/accepted
    delivered_orders = [o for o in orders if o.status == 'delivered']
    cancelled_orders = [o for o in orders if o.status in cancelled_statuses]
    
    total_revenue = sum(o.total_amount for o in delivered_orders)
    avg_order_value = total_revenue / len(delivered_orders) if delivered_orders else 0
    cancellation_rate = (len(cancelled_orders) / total_orders * 100) if total_orders else 0

    revenue_map = {}
    current = s_date
    while current <= e_date:
        revenue_map[current.strftime("%Y-%m-%d")] = 0
        current += timedelta(days=1)
    
    for o in delivered_orders:
        d_str = o.order_date.strftime("%Y-%m-%d")
        if d_str in revenue_map:
            revenue_map[d_str] += float(o.total_amount)
            
    revenue_trend = [
        ChartDataPoint(name=d, value=v) 
        for d, v in revenue_map.items()
    ]

    status_counts = {}
    for o in orders:
        status_counts[o.status] = status_counts.get(o.status, 0) + 1
    
    status_dist = [
        ChartDataPoint(name=s, value=c)
        for s, c in status_counts.items()
    ]

    non_cancelled_orders = [o for o in orders if o.status not in cancelled_statuses]
    meal_counts = {}
    for o in non_cancelled_orders:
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
            revenue_growth=0.0,
            orders_growth=0.0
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
    """Get deep insights into customer behavior."""
    result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    profiles = result.scalars().all()
    
    if not profiles:
        return []
    
    customer_ids = [p.user_id for p in profiles if p.user]
    
    if not customer_ids:
        return []
    
    orders_result = await db.execute(
        select(Order)
        .where(
            Order.customer_id.in_(customer_ids),
            Order.vendor_id == vendor.id
        )
        .order_by(Order.customer_id, Order.order_date.desc())
    )
    all_orders = orders_result.scalars().all()
    
    orders_by_customer = defaultdict(list)
    for order in all_orders:
        orders_by_customer[order.customer_id].append(order)
    
    insights = []
    today = get_ist_now().date()
    
    for profile in profiles:
        if not profile.user:
            continue
        
        orders = orders_by_customer.get(profile.user_id, [])
        
        total_orders = len(orders)
        valid_orders = [o for o in orders if o.status == 'delivered']
        total_spend = sum(o.total_amount for o in valid_orders)
        
        last_order_date = orders[0].order_date if orders else None
        days_since = (today - last_order_date.date()).days if last_order_date else 999
        
        if total_orders > 50:
            tier = 'Gold'
        elif total_orders > 20:
            tier = 'Silver'
        else:
            tier = 'Bronze'
            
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
    """Get menu performance matrix data."""
    items_result = await db.execute(
        select(MenuItem).where(MenuItem.vendor_id == vendor.id)
    )
    menu_items = items_result.scalars().all()
    
    if not menu_items:
        return []
    
    menu_item_ids = [item.id for item in menu_items]
    
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    sales_result = await db.execute(
        select(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            OrderItem.menu_item_id.in_(menu_item_ids),
            Order.status.notin_(cancelled_statuses)
        )
    )
    all_sales = sales_result.scalars().all()
    
    sales_by_item = defaultdict(lambda: {"quantity": 0, "revenue": 0})
    for sale in all_sales:
        sales_by_item[sale.menu_item_id]["quantity"] += sale.quantity
        sales_by_item[sale.menu_item_id]["revenue"] += float(sale.price_at_time * sale.quantity)
    
    matrix = []
    
    for item in menu_items:
        item_sales = sales_by_item.get(item.id, {"quantity": 0, "revenue": 0})
        quantity_sold = item_sales["quantity"]
        revenue = item_sales["revenue"]
        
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
