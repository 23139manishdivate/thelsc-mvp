"""
Customer Router - Main Entry Point

This router combines all customer sub-routers into a single router.
The endpoints have been broken down into smaller, focused files:

- api/vendors.py - Vendor discovery & selection
- api/orders.py - Order placement & management
- api/billing.py - Billing & payment info
"""

from fastapi import APIRouter

from src.modules.customer.api import vendors, orders, billing

router = APIRouter(prefix="/customer", tags=["Customer"])

# Include all sub-routers
router.include_router(vendors.router)
router.include_router(orders.router)
router.include_router(billing.router)
