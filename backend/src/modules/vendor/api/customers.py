"""
Vendor Customers Endpoints

Handles customer management and directory for vendors.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload
from typing import List
from uuid import UUID
from datetime import datetime

from src.core.database import get_db
from src.shared.models import User, Vendor, Order, OrderItem, CustomerProfile
from src.shared.schemas import (
    VendorCustomerResponse, VendorCustomerDirectoryItem, 
    OrderResponse, OrderItemResponse, BillingResponse
)
from src.modules.vendor.dependencies import get_current_vendor

router = APIRouter()


@router.get("/billing", response_model=BillingResponse)
async def get_billing(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get billing summary for vendor."""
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
    """Get all customers who have set this vendor as their default."""
    result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    customer_profiles = result.scalars().all()
    
    if not customer_profiles:
        return []
    
    customer_ids = [p.user_id for p in customer_profiles if p.user]
    
    if not customer_ids:
        return []
    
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
    
    billing_by_customer = {
        row.customer_id: {"total": row.total or 0, "count": row.count or 0}
        for row in billing_rows
    }
    
    response = []
    for profile in customer_profiles:
        if not profile.user:
            continue
        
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
    """Get a comprehensive directory of all customers who have ever ordered."""
    # Exclude cancelled orders from lifetime value and order count calculations
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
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
        .where(
            Order.vendor_id == vendor.id,
            Order.status.notin_(cancelled_statuses)  # Exclude cancelled orders
        )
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
            items=order_items,
            cancellation_reason=order.cancellation_reason,
            cancelled_by=order.cancelled_by,
            cancelled_at=order.cancelled_at
        ))
    
    return response
