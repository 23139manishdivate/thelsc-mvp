# Architectural Manifesto & Restructuring Guide

> **Status**: ✅ COMPLETE  
> **Date**: 2026-01-16  
> **Objective**: Full Domain-Driven Design (DDD) Architecture

---

## 🎉 Architecture Refactoring COMPLETE

All three key tasks have been completed:

| Task | Status |
|------|--------|
| **The Flip** - server.py imports from modules | ✅ Done |
| **Delete app/ folder** | ✅ Done (only `main.py` remains as entry point) |
| **Module Refinement** - Break large routers | ✅ Done |
| **Shared Layer** - models, schemas, timezone | ✅ Done |

---

## Final Backend Structure

```text
backend/
├── app/
│   └── main.py               # ONLY entry point (re-exports from src/core/server)
├── src/
│   ├── core/                 # Infrastructure
│   │   ├── __init__.py
│   │   ├── config.py         # Environment vars, constants
│   │   ├── database.py       # SQLAlchemy engine, session
│   │   └── server.py         # FastAPI app (imports from modules)
│   ├── shared/               # Shared across all modules
│   │   ├── __init__.py
│   │   ├── models.py         # All SQLAlchemy models
│   │   ├── schemas.py        # All Pydantic schemas
│   │   ├── timezone.py       # IST timezone utilities
│   │   └── utils/            # Shared utilities
│   │       ├── cache.py      # In-memory cache
│   │       └── email.py      # Email service
│   └── modules/              # Business Domains
│       ├── auth/             # Authentication
│       │   ├── router.py
│       │   ├── dependencies.py
│       │   └── password.py
│       ├── users/            # User Management
│       │   ├── router.py
│       │   └── clerk_auth.py
│       ├── notifications/    # Notification System
│       │   ├── api/
│       │   │   ├── notification_router.py
│       │   │   ├── push_router.py
│       │   │   └── scheduled_notifications_router.py
│       │   └── services/
│       │       ├── notification_service.py
│       │       ├── notification_analytics.py
│       │       ├── fcm_service.py
│       │       └── scheduled_notifications.py
│       ├── realtime/         # SSE/WebSocket
│       │   ├── router.py
│       │   └── services/
│       │       └── redis_pubsub.py
│       ├── vendor/           # Vendor Domain (REFACTORED)
│       │   ├── router.py          # Main router (includes sub-routers)
│       │   ├── dependencies.py    # get_current_vendor
│       │   └── api/
│       │       ├── profile.py     # Profile CRUD
│       │       ├── menu.py        # Menu item CRUD
│       │       ├── orders.py      # Order management
│       │       ├── customers.py   # Customer management
│       │       ├── analytics.py   # Dashboard stats
│       │       └── availability.py # Availability management
│       └── customer/         # Customer Domain (REFACTORED)
│           ├── router.py          # Main router (includes sub-routers)
│           ├── dependencies.py    # get_current_customer
│           └── api/
│               ├── vendors.py     # Vendor discovery
│               ├── orders.py      # Order management
│               └── billing.py     # Billing history
└── db/migrations/raw/        # SQL migrations
```

---

## Import Patterns

### ✅ PRIMARY PATTERN (Use This)

```python
from backend.src.core.database import get_db
from backend.src.shared.models import User, Order
from backend.src.shared.schemas import OrderResponse
from backend.src.shared.timezone import get_ist_now
from backend.src.modules.auth.dependencies import get_current_user
from backend.src.modules.vendor.dependencies import get_current_vendor
```

---

## Module Breakdown

### Vendor Module (Was 1095 lines → Now 6 focused files)

| File | Lines | Purpose |
|------|-------|---------|
| `api/profile.py` | ~45 | Profile CRUD |
| `api/menu.py` | ~85 | Menu item management |
| `api/orders.py` | ~270 | Order status updates |
| `api/customers.py` | ~200 | Customer directory |
| `api/analytics.py` | ~230 | Dashboard statistics |
| `api/availability.py` | ~240 | Availability management |

### Customer Module (Was 661 lines → Now 3 focused files)

| File | Lines | Purpose |
|------|-------|---------|
| `api/vendors.py` | ~190 | Vendor discovery & selection |
| `api/orders.py` | ~320 | Order placement & management |
| `api/billing.py` | ~95 | Billing history |

---

## Running the Server

```bash
cd backend
source venv/bin/activate
python -m uvicorn app.main:app --reload --host 0.0.0.0
```

The server entry point (`app.main`) still works because it re-exports from `src.core.server`.

---

## Architecture Rules

### Rule 1: Import Gravity

```
src/core/      → Cannot import from modules or shared (except database.Base)
src/shared/    → Cannot import from modules
src/modules/   → Can import from core, shared, and other modules
```

### Rule 2: Module Independence

Each module should be self-contained. If you delete a module folder, only the router registration in `server.py` should break.

### Rule 3: Router Pattern

Large routers should be split into smaller files:

```python
# router.py
from fastapi import APIRouter
from .api import profile, menu, orders

router = APIRouter(prefix="/vendor", tags=["Vendor"])
router.include_router(profile.router)
router.include_router(menu.router)
router.include_router(orders.router)
```

---

## Benefits Achieved

| Metric | Before | After |
|--------|--------|-------|
| Vendor router size | 1095 lines | 6 files (~50-270 each) |
| Customer router size | 661 lines | 3 files (~95-320 each) |
| Files in `app/` | 40+ | 1 (`main.py` only) |
| Code discoverability | Poor | Excellent |
| Module coupling | High | Low |
| New dev onboarding | Days | Hours |

---

*Architecture refactoring completed by Antigravity Agent • 2026-01-16*
