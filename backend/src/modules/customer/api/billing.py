"""
Customer Billing Endpoints

Handles billing and payment-related functionality for customers.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from decimal import Decimal
from collections import defaultdict

from src.core.database import get_db
from src.shared.models import Order, OrderItem
from src.shared.schemas import (
    CustomerBillingResponse, CustomerOrderResponse, 
    OrderItemResponse, VendorBillingGroup
)
from src.modules.customer.dependencies import get_current_customer

router = APIRouter()


@router.get("/billing", response_model=CustomerBillingResponse)
async def get_billing(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get total billing (sum of all delivered orders) grouped by vendor."""
    user = current["user"]
    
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
    
    vendor_orders = defaultdict(list)
    
    for order in orders:
        vendor_orders[order.vendor_id].append(order)
    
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
