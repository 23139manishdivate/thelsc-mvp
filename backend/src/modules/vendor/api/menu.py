"""
Vendor Menu Endpoints

Handles menu item CRUD operations.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from uuid import UUID

from src.core.database import get_db
from src.shared.models import MenuItem, Vendor
from src.shared.schemas import MenuItemCreate, MenuItemUpdate, MenuItemResponse
from src.modules.vendor.dependencies import get_current_vendor

router = APIRouter()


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
