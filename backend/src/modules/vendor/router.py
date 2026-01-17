"""
Vendor Router - Main Entry Point

This router combines all vendor sub-routers into a single router.
The endpoints have been broken down into smaller, focused files:

- api/profile.py - Profile CRUD
- api/menu.py - Menu item CRUD
- api/orders.py - Order management
- api/customers.py - Customer management & billing
- api/analytics.py - Dashboard stats & insights
- api/availability.py - Availability management
"""

from fastapi import APIRouter

from src.modules.vendor.api import profile, menu, orders, customers, analytics, availability

router = APIRouter(prefix="/vendor", tags=["Vendor"])

# Include all sub-routers
router.include_router(profile.router)
router.include_router(menu.router)
router.include_router(orders.router)
router.include_router(customers.router)
router.include_router(analytics.router)
router.include_router(availability.router)
