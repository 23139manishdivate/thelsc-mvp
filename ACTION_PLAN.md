# TheLSC MVP - Performance Optimization & Azure Migration Action Plan

> **Status**: IN-PROGRESS  
> **Created**: 2026-01-18  
> **Last Updated**: 2026-01-22 (Session 3)  
> **Objective**: Transform TheLSC from B- tier to A-tier architecture, targeting sub-500ms API responses and 95+ Vercel RES score

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Current State Analysis](#current-state-analysis)
3. [Root Cause Analysis](#root-cause-analysis)
4. [Azure Free Tier Services](#azure-free-tier-services)
5. [Phase 1: Immediate Wins](#phase-1-immediate-wins-this-week) - **COMPLETE**
6. [Phase 2: Azure Migration](#phase-2-azure-migration-week-2-3) - **COMPLETE**
7. [Phase 3: CI/CD & Optimization](#phase-3-cicd--optimization) - **IN PROGRESS**
8. [Phase 4: Future Enhancements](#phase-4-future-enhancements-when-scaling)
9. [Success Metrics](#success-metrics)
10. [Risk Assessment](#risk-assessment)
11. [Rollback Strategy](#rollback-strategy)

---

## Executive Summary

### The Problem

TheLSC MVP is suffering from severe performance issues:

| Metric | Current | Target | Gap |
| -------- | --------- | -------- | ----- |
| Real Experience Score (Vercel) | 62 | 90+ | -28 points |
| Time to First Byte (TTFB) | 2.55s | <200ms | 12.75x slower |
| First Contentful Paint (FCP) | 2.85s | <1.0s | 2.85x slower |
| Largest Contentful Paint (LCP) | 3.93s | <2.5s | 1.57x slower |
| Cumulative Layout Shift (CLS) | 0.31 | <0.1 | 3.1x worse |
| Vendor Discovery API | 5+ seconds | <500ms | 10x slower |

### The Root Causes

1. **Render Free Tier Cold Starts** - Backend sleeps after 15 minutes of inactivity
2. **NullPool Connection Strategy** - Creates new PostgreSQL connections per request
3. **No API Response Caching** - Every request hits the database
4. **Missing Optimistic UI** - Frontend waits for API before updating
5. **Underutilized Redis** - Only used for pub/sub, not caching
6. **Dead Dependencies** - next-pwa, lucide-react adding to bundle size
7. **5-second Token Timeout** - Blocking every authenticated request

### The Solution

A phased approach combining:

- **Immediate code optimizations** (no infrastructure changes)
- **Azure migration** (leveraging $100 student credits + free tier services)
- **Caching strategy implementation** (Redis + Edge caching)
- **Frontend performance patterns** (Optimistic UI)

---

## Current State Analysis

### Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────────┐
│                         CURRENT ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                       │
│  User (India) ──────► Vercel Edge (Global) ──────► Render (Singapore) │
│                              │                            │           │
│                              │                            ▼           │
│                              │                    Supabase (Singapore)│
│                              │                      + PgBouncer       │
│                              │                                        │
│                              ▼                                        │
│                    [Clerk Auth (US)]                                  │
│                                                                       │
└─────────────────────────────────────────────────────────────────────┘
```

### Technology Stack

#### Backend (FastAPI + Python)

| Component | Technology | Assessment |
| ----------- | ------------ | ------------ |
| Framework | FastAPI 0.128.0 | ✅ Excellent choice |
| ORM | SQLAlchemy 2.0.45 (async) | ✅ Good, but N+1 risk |
| DB Driver | asyncpg 0.31.0 | ✅ Correct for PostgreSQL |
| Auth | PyJWT + Clerk | ✅ Modern approach |
| Email | Resend | ✅ Simple, effective |
| Push | pywebpush + FCM | ✅ Comprehensive |
| Cache | Redis (underutilized) | ⚠️ Needs expansion |

**Backend Lines of Code:** ~8,000 lines  
**Backend Dependencies:** 17 packages (lean)

#### Frontend (Next.js + React)

| Component | Technology | Assessment |
| ----------- | ------------ | ------------ |
| Framework | Next.js 16.1.1 | ✅ Latest |
| Styling | Tailwind CSS 4 | ✅ Modern |
| State | React Context | ✅ Simple for now |
| Icons | @tabler/icons-react + lucide-react | ⚠️ Duplicate |
| Charts | Recharts | ✅ Good choice |
| Animation | Framer Motion | ✅ But heavy |
| PWA | Manual (next-pwa unused) | ⚠️ Dead dependency |

**Frontend Lines of Code:** ~22,000 lines  
**Frontend Dependencies:** 43 packages (could trim)

#### Database Schema

| Table | Purpose | Indexes |
| ------- | --------- | --------- |
| users | User accounts | clerk_id, email, phone |
| vendors | Vendor profiles | user_id, is_active |
| menu_items | Menu items | vendor_id, is_available |
| customer_profiles | Customer data | user_id, default_vendor_id |
| orders | Order records | customer_id, vendor_id, status, order_date |
| order_items | Order line items | order_id, menu_item_id |
| notifications | User notifications | user_id, created_at, is_read |
| vendor_availability | Availability calendar | vendor_id, date |
| notification_preferences | User prefs | user_id |
| scheduled_notifications | Scheduled messages | vendor_id, scheduled_at |
| push_subscriptions | Web push tokens | user_id, endpoint |

**Total Tables:** 11 (reasonable complexity)

---

## Root Cause Analysis

### Problem 1: Render Free Tier Cold Starts (CRITICAL)

**What's Happening:**

- Render free tier instances **spin down after 15 minutes** of inactivity
- When a request arrives, the instance must:
  1. Boot the container (~10-30 seconds)
  2. Load Python runtime
  3. Initialize FastAPI application
  4. Establish database connections
- This adds **30-90 seconds** to the first request after idle

**Evidence:**

```yaml
# render.yaml
plan: free  # ← This is the problem
```

**Impact:**

- Users experience 30+ second waits after periods of inactivity
- Vercel Speed Insights shows high TTFB because it measures real user experience
- The 2.55s TTFB is likely an average including some cold start requests

**Solution:**

- Migrate to Azure App Service B1 tier (always-on, ~$13/month)
- Or upgrade to Render paid tier (but Azure offers more value)

---

### Problem 2: NullPool Connection Strategy (CRITICAL)

**What's Happening:**

```python
# backend/src/core/database.py (Line 110-113)
engine_kwargs = {
    "echo": True,  # SQL logging (performance hit)
    "poolclass": NullPool,  # ← CREATES NEW CONNECTION EVERY REQUEST
}
```

**The Issue:**

- `NullPool` means SQLAlchemy creates a **new TCP connection** to PostgreSQL for every single request
- Each new connection requires:
  1. TCP handshake (1 round trip)
  2. TLS negotiation (2-3 round trips)
  3. PostgreSQL authentication
  4. Connection to PgBouncer pool

**The Math:**

- Singapore → Singapore latency: ~1-2ms per round trip
- New connection overhead: 5-10 round trips × 1.5ms = **7.5-15ms per request** just for connection
- Add actual query time on top

**Why NullPool Was Chosen:**
The comments explain:

```python
# Use NullPool to delegate connection pooling entirely to PgBouncer
# This prevents the application from holding idle connections
```

**The Irony:**

- PgBouncer pools connections at the database level
- But the app still pays the cost of establishing connections to PgBouncer
- This is appropriate for serverless/Lambda (ephemeral instances)
- But for a persistent backend server, connection reuse would be better

**Solution Options:**

1. **Keep NullPool** but reduce timeout values
2. **Switch to AsyncpgPool** with small pool size (works with PgBouncer in transaction mode)
3. **Migrate to Azure PostgreSQL** (no PgBouncer, native pooling)

---

### Problem 3: No API Response Caching (HIGH)

**What's Happening:**
The `/customer/vendors` endpoint:

```python
@router.get("/vendors", response_model=List[VendorDiscoveryWithAvailability])
async def discover_vendors(area: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    # Every request hits the database
    query = select(Vendor).where(Vendor.is_active == True)
    # ... more queries for availability
```

**The Issue:**

- Vendor list changes rarely (maybe once a week for a new vendor)
- Availability changes once a day at most
- But we're querying the database on **every single page load**

**Impact:**

- Unnecessary database load
- 500ms+ response times for data that's essentially static
- Poor user experience

**Solution:**

- **In-memory cache** (5-minute TTL) for vendor list
- **Redis cache** for more sophisticated caching
- **Edge caching** (Vercel Cache-Control headers)

---

### Problem 4: Missing Optimistic UI (HIGH)

**What's Happening:**
When a user performs an action (add to cart, place order, accept order), the frontend:

1. Makes API request
2. **Waits** for response
3. Updates UI only on success

**The Issue:**

- Network latency (backend is in Singapore)
- User perceives the app as "slow" and "laggy"
- Every interaction feels heavy

**Best Practice (from systems-engineering.md):**
> *"When I click 'Like,' the heart turns red instantly. I don't wait for the round trip to the US backend. If the backend fails 500ms later, then we revert the UI and show an error."*

**Solution:**

- Update UI state immediately on user action
- Show pending state (subtle spinner or animation)
- Revert on error with toast notification

---

### Problem 5: Underutilized Redis (MEDIUM)

**Current Usage:**

```python
# Only used for real-time pub/sub
from src.modules.realtime.services.redis_pubsub import ...
```

**Not Used For:**

- Rate limiting (no protection against abuse)
- Session caching (every request validates token)
- API response caching (vendor list, menu items)
- Hot data caching (frequently accessed records)

**Impact:**

- All load goes to PostgreSQL
- No protection against request floods
- Missed performance optimization opportunity

---

### Problem 6: Dead Dependencies (LOW)

**next-pwa:**

```typescript
// next.config.ts
// Custom PWA implementation is used instead of next-pwa
// Service worker is registered manually
```

- Package is installed but not used
- Adds to `node_modules` size and install time
- Potential security debt

**lucide-react:**

- Both `lucide-react` and `@tabler/icons-react` are installed
- Using two icon libraries = larger bundle
- Decision: Use only `@tabler/icons-react`

---

### Problem 7: 5-Second Token Timeout (MEDIUM)

```typescript
// frontend/src/lib/api/client.ts
const getTokenWithTimeout = async (timeoutMs: number = 5000)
```

**The Issue:**

- Every authenticated API request waits up to 5 seconds for token
- Token should be cached by Clerk and returned instantly
- 5 seconds is excessive for a cache hit

**Solution:**

- Reduce to 2000ms (still generous for edge cases)
- Consider eagerly refreshing tokens before expiry

---

## Azure Free Tier Services

### Always Free Services (No Cost, No Credits Required)

| Service | Free Allowance | Use Case for TheLSC |
| --------- | --------------- | --------------------- |
| **Azure App Service** | 10 apps (F1 tier) | ⚠️ F1 has limitations, use B1 instead |
| **Azure Functions** | 1M executions/month | Scheduled jobs, webhooks |
| **Azure Cosmos DB** | 1000 RU/s, 25GB | NOT recommended (use PostgreSQL) |
| **Azure Blob Storage** | 5GB LRS | Static assets, user uploads |
| **Azure CDN** | 1GB/month egress | Static asset delivery |
| **Azure Active Directory** | 50,000 MAU | NOT needed (using Clerk) |
| **Azure DevOps** | 5 users, unlimited repos | CI/CD pipelines |
| **Azure Monitor** | Basic metrics | Application monitoring |
| **Azure Key Vault** | 10,000 operations | Secrets management |

### 12-Month Free Services (New Account)

| Service | Free Allowance | Monthly Value |
| --------- | --------------- | --------------- |
| **Azure Database for PostgreSQL** | B1ms, 32GB, 750 hours | ~$15/month |
| **Azure Cache for Redis** | C0, 250MB | ~$13/month |
| **Azure Kubernetes Service** | Control plane free | Management fees |
| **Azure Container Instances** | 100,000 vCPU-s, 1 GB-s | ~$5/month |

### Student Credits Strategy ($100/year)

**Optimal Allocation:**

| Service | Tier | Monthly Cost | Purpose |
| --------- | ------ | -------------- | --------- |
| Azure App Service | **B1** | ~$13.14 | Backend (always-on, no cold starts) |
| Azure PostgreSQL Flexible | **B1ms** | ~$15.19 | Primary database |
| Azure Cache for Redis | **C0** | ~$13.14 | Caching, rate limiting |

**Total Monthly:** ~$41.47  
**Monthly Credits:** ~$8.33 ($100/12)  
**Gap:** ~$33/month → need to use **12-month free tier** strategically

**Optimized Strategy:**

| Service | Approach | Effective Cost |
| --------- | ---------- | ---------------- |
| PostgreSQL | Use 12-month free tier (B1ms, 750 hrs) | **$0** for first year |
| Redis | Use 12-month free tier (C0, 250MB) | **$0** for first year |
| App Service B1 | Use student credits | **~$13/month** |

**Remaining Credits:** $100 - ($13 × 12) = **-$56** → Need to supplement or use F1 for some months

### Alternative: Hybrid Approach

| Service | Platform | Cost |
| --------- | ---------- | ------ |
| Backend | Azure App Service B1 | $13/month (student credits) |
| PostgreSQL | **Neon.tech** (generous free tier) | **$0** |
| Redis | **Upstash** (free tier) | **$0** |
| Frontend | **Vercel** (keep current) | **$0** |

This gives you:

- Always-on backend
- Generous database (Neon has 0.5GB storage, 3GB data transfer free)
- Free Redis with 10K commands/day
- Keep Vercel's excellent frontend CDN

---

## DevOps, CI/CD & Observability Strategy

### Do You Need Docker?

### Current Assessment: NOT YET

| Factor | Docker | Native Runtime | Winner |
| -------- | -------- | ---------------- | -------- |
| Deployment consistency | ✅ Identical everywhere | ⚠️ May vary | Docker |
| Build time | ⚠️ Longer | ✅ Faster | Native |
| Cold start | ⚠️ Slower (image pull) | ✅ Faster | Native |
| Debugging | ⚠️ More complex | ✅ Simple | Native |
| Cost | ⚠️ Registry storage | ✅ Free | Native |

**Decision:** Use Azure App Service native Python runtime. Add Docker later when you have 3+ services.

---

### Do You Need Kubernetes?

### Current Assessment: ABSOLUTELY NOT

**Why:**

- Kubernetes is for orchestrating 10+ containers
- Minimum viable AKS node = ~$50/month (your entire annual budget in 2 months)
- Azure App Service handles everything K8s would at your scale
- You have 0 users; auto-scaling is irrelevant

**When to consider K8s:** When you have 50K+ users and need multi-service orchestration.

---

### CI/CD Pipeline (GitHub Actions)

### Assessment: ESSENTIAL - Implement Now

**Free Tier:**

- Public repos: Unlimited minutes
- Private repos: 2,000 minutes/month
- Your estimated usage: ~100 minutes/month (5% of quota)

**Recommended Pipeline:**

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy TheLSC

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

env:
  PYTHON_VERSION: '3.11'

jobs:
  # ============= LINT & TYPE CHECK =============
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: ${{ env.PYTHON_VERSION }}
          cache: 'pip'
      
      - name: Install dependencies
        run: |
          cd backend
          pip install ruff mypy
          pip install -r requirements.txt
      
      - name: Run linter
        run: |
          cd backend
          ruff check src/

  # ============= BACKEND TESTS =============
  test-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: ${{ env.PYTHON_VERSION }}
          cache: 'pip'
      
      - name: Install dependencies
        run: |
          cd backend
          pip install -r requirements.txt
          pip install pytest pytest-asyncio httpx
      
      - name: Run tests
        run: |
          cd backend
          python -m pytest tests/ -v --tb=short
        env:
          ENVIRONMENT: test
          DATABASE_URL: sqlite+aiosqlite:///./test.db

  # ============= FRONTEND TESTS =============
  test-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: frontend/package-lock.json
      
      - name: Install dependencies
        run: |
          cd frontend
          npm ci
      
      - name: Type check
        run: |
          cd frontend
          npx tsc --noEmit
      
      - name: Lint
        run: |
          cd frontend
          npm run lint

  # ============= DEPLOY BACKEND =============
  deploy-backend:
    needs: [lint, test-backend]
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Deploy to Azure App Service
        uses: azure/webapps-deploy@v3
        with:
          app-name: thelsc-backend
          publish-profile: ${{ secrets.AZURE_PUBLISH_PROFILE }}
          package: ./backend

  # ============= DEPLOY FRONTEND =============
  # Note: Vercel auto-deploys on push - this job just tracks status
  deploy-frontend:
    needs: [test-frontend]
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    
    steps:
      - name: Trigger Vercel deployment
        run: echo "Vercel auto-deploys on push to main"
```

---

### Observability Stack (All Free)

| Tool | Purpose | Free Tier | Priority |
| ------ | --------- | ----------- | ---------- |
| **Vercel Analytics** | Frontend metrics | ✅ Included | Already using |
| **Vercel Speed Insights** | Core Web Vitals | ✅ Included | Already using |
| **Azure Monitor** | Backend metrics | ✅ Basic included | High |
| **Azure Log Analytics** | Log aggregation | 5GB/month free | Medium |
| **Sentry** | Error tracking | 5K events/month | High |
| **Checkly** | Uptime monitoring | 5 checks free | Medium |
| **BetterStack** | Beautiful logs | 1GB/month free | Optional |

**Implementation Priority:**

1. **Structured Logging Middleware** (Day 1)
2. **Sentry Integration** (Day 1)
3. **Request Timing Headers** (Day 1)
4. **Checkly Uptime Checks** (Day 2)
5. **Azure Log Analytics** (Post-migration)

---

### Structured Logging Implementation

Add to `backend/src/core/middleware.py`:

```python
import time
import logging
import uuid
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("api")

class TimingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = str(uuid.uuid4())[:8]
        start = time.perf_counter()
        
        # Add request ID to state for use in handlers
        request.state.request_id = request_id
        
        response = await call_next(request)
        
        duration_ms = (time.perf_counter() - start) * 1000
        
        # Log request details (structured for parsing)
        logger.info(
            f"[{request_id}] {request.method} {request.url.path} "
            f"-> {response.status_code} ({duration_ms:.2f}ms)"
        )
        
        # Add timing header for client-side debugging
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time"] = f"{duration_ms:.2f}ms"
        
        return response
```

Register in `server.py`:

```python
from src.core.middleware import TimingMiddleware
app.add_middleware(TimingMiddleware)
```

---

### Sentry Integration

**Installation:**

```bash
cd backend
pip install sentry-sdk[fastapi]
```

Add to `requirements.txt`:

```text
sentry-sdk[fastapi]==2.0.0
```

**Configuration in `server.py`:**

```python
import sentry_sdk

# Initialize Sentry (before app creation)
if IS_PRODUCTION:
    sentry_sdk.init(
        dsn=os.getenv("SENTRY_DSN"),
        environment="production",
        traces_sample_rate=0.1,  # 10% of requests for performance
        profiles_sample_rate=0.1,  # 10% for profiling
        send_default_pii=False,  # Don't send user emails/IPs
    )
    logger.info("Sentry error tracking initialized")
```

**Get DSN:**

1. Sign up at [sentry.io](https://sentry.io)
2. Create Python project
3. Copy DSN to environment variables

---

### Uptime Monitoring (Checkly)

**Free Tier:** 5 checks, 1-minute intervals

**Recommended Checks:**

| Check | URL | Assertions |
| ------- | ----- | ------------ |
| API Health | `/health` | Status 200, < 2s |
| API Deep Health | `/health/deep` | Status 200, `database.status == "connected"` |
| Vendor Discovery | `/customer/vendors` | Status 200, < 3s |
| Frontend | `https://thelsc.vercel.app` | Status 200, < 2s |

**Setup:**

1. Sign up at [checklyhq.com](https://www.checklyhq.com)
2. Create API checks for critical endpoints
3. Configure alerts (email/Slack)

---

### Cost Summary (DevOps Stack)

| Component | Tool | Monthly Cost |
| ----------- | ------ | -------------- |
| CI/CD | GitHub Actions | $0 |
| Error Tracking | Sentry | $0 |
| Uptime Monitoring | Checkly | $0 |
| Log Aggregation | Azure Log Analytics | $0 (5GB) |
| Frontend Analytics | Vercel | $0 |
| **Total DevOps** | | **$0** |

---

### Secret Management

**GitHub Secrets Required (for automated backups):**

| Secret | Purpose |
| -------- | --------- |
| `SUPABASE_DB_HOST` | Database host for pg_dump |
| `SUPABASE_DB_PASSWORD` | Database password |

Set these in: GitHub Repo → Settings → Secrets → Actions

---

## Phase 1: Immediate Wins (This Week)

### 1.1 Remove Dead Dependencies

**Task:** Remove unused npm packages

**Files to Modify:**

- `frontend/package.json`

**Commands:**

```bash
cd frontend
npm uninstall next-pwa lucide-react
```

**Impact:**

- Smaller `node_modules`
- Faster install times
- Reduced bundle size

**Verification:**

```bash
npm run build
npm run dev  # Test PWA still works
```

---

### 1.2 Reduce Token Timeout

**Task:** Reduce Clerk token retrieval timeout from 5s to 2s

**File:** `frontend/src/lib/api/client.ts`

**Current Code (Line 53):**

```typescript
const getTokenWithTimeout = async (timeoutMs: number = 5000): Promise<string | null> => {
```

**New Code:**

```typescript
const getTokenWithTimeout = async (timeoutMs: number = 2000): Promise<string | null> => {
```

**Rationale:**

- Tokens should be cached and return in <100ms
- 2 seconds is still generous for edge cases
- Prevents 5-second hangs on token issues

---

### 1.3 Reduce Database Timeouts

**Task:** Reduce connection and command timeouts

**File:** `backend/src/core/database.py`

**Current Code (Lines 98-105):**

```python
connect_args = {
    "statement_cache_size": 0,
    "server_settings": {"jit": "off"},
    "command_timeout": 120,  # ← Too long
    "timeout": 60,  # ← Too long
}
```

**New Code:**

```python
connect_args = {
    "statement_cache_size": 0,
    "server_settings": {"jit": "off"},
    "command_timeout": 30,  # Reduced: queries should complete in < 30s
    "timeout": 15,  # Reduced: connection should establish in < 15s
}
```

**Rationale:**

- If a query takes 2 minutes, something is wrong
- Fail fast, show error, let user retry
- Prevents hung connections consuming resources

---

### 1.4 Disable SQL Echo Logging in Production

**Task:** Stop logging every SQL query (massive performance impact)

**File:** `backend/src/core/database.py`

**Current Code (Line 111):**

```python
engine_kwargs = {
    "echo": True,  # ← LOGGING EVERY SQL STATEMENT
    "poolclass": NullPool,
}
```

**New Code:**

```python
engine_kwargs = {
    "echo": False,  # Disable SQL logging for performance
    "poolclass": NullPool,
}
```

**Rationale:**

- Logging is I/O bound
- Every SQL statement being logged = disk/stdout writes
- This alone could improve response times by 50-100ms

---

### 1.5 Add Vendor Discovery Caching

**Task:** Cache vendor list for 5 minutes

**File:** `backend/src/modules/customer/api/vendors.py`

**Implementation:**

```python
"""
Customer Vendors Endpoints

Handles vendor discovery and selection for customers.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, cast, String
from typing import List, Optional
from datetime import timedelta, datetime
import logging

from src.core.database import get_db
from src.shared.models import Vendor, VendorAvailability
from src.shared.schemas import (
    VendorDiscoveryResponse, VendorDiscoveryWithAvailability,
    MealAvailability, VendorAvailabilityDisplay,
    SetDefaultVendorRequest, VendorLockStatusResponse,
    CustomerProfileCreate
)
from src.shared.timezone import get_ist_now
from src.modules.customer.dependencies import get_current_customer, get_monthly_order_count

router = APIRouter()
logger = logging.getLogger(__name__)

# ============== VENDOR CACHE ==============
# Simple in-memory cache for vendor discovery
# Cache is invalidated after 5 minutes
# This reduces database load for a rarely-changing dataset

_vendor_cache: dict = {}
_vendor_cache_time: Optional[datetime] = None
VENDOR_CACHE_TTL_SECONDS = 300  # 5 minutes


def _get_cache_key(area: Optional[str]) -> str:
    """Generate cache key based on query parameters."""
    return f"vendors:{area or 'all'}"


def _is_cache_valid() -> bool:
    """Check if cache is still valid."""
    if _vendor_cache_time is None:
        return False
    return (datetime.now() - _vendor_cache_time).total_seconds() < VENDOR_CACHE_TTL_SECONDS


def invalidate_vendor_cache():
    """Call this when vendor data changes (profile update, new vendor, etc.)"""
    global _vendor_cache, _vendor_cache_time
    _vendor_cache = {}
    _vendor_cache_time = None
    logger.info("Vendor cache invalidated")


# ============== ENDPOINTS ==============

@router.get("/vendors", response_model=List[VendorDiscoveryWithAvailability])
async def discover_vendors(
    area: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """Discovery feed: Get list of vendors with availability info.
    
    Performance Optimization:
    - Results are cached for 5 minutes
    - Cache is keyed by area parameter
    - Availability data is refreshed with each request (changes daily)
    """
    global _vendor_cache, _vendor_cache_time
    
    cache_key = _get_cache_key(area)
    
    # Check cache for vendor base data
    if _is_cache_valid() and cache_key in _vendor_cache:
        vendors = _vendor_cache[cache_key]
        logger.debug(f"Vendor cache HIT for key: {cache_key}")
    else:
        # Cache miss - fetch from database
        logger.debug(f"Vendor cache MISS for key: {cache_key}")
        
        query = select(Vendor).where(Vendor.is_active == True)
        
        if area:
            query = query.where(
                cast(Vendor.service_areas, String).like(f'%"{area}"%')
            )
        
        result = await db.execute(query)
        vendors = result.scalars().all()
        
        # Update cache
        _vendor_cache[cache_key] = vendors
        _vendor_cache_time = datetime.now()
    
    if not vendors:
        return []
    
    # Availability data is always fresh (changes daily)
    today = get_ist_now().date()
    tomorrow = today + timedelta(days=1)
    
    vendor_ids = [v.id for v in vendors]
    
    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id.in_(vendor_ids),
            VendorAvailability.date.in_([today, tomorrow])
        )
    )
    availability_records = availability_result.scalars().all()
    
    availability_map = {}
    for record in availability_records:
        vendor_id = str(record.vendor_id)
        if vendor_id not in availability_map:
            availability_map[vendor_id] = {}
        availability_map[vendor_id][record.date] = record
    
    response = []
    for vendor in vendors:
        vendor_id = str(vendor.id)
        vendor_availability = availability_map.get(vendor_id, {})
        
        today_record = vendor_availability.get(today)
        today_availability = MealAvailability(
            lunch=today_record.lunch_available if today_record else True,
            dinner=today_record.dinner_available if today_record else True
        )
        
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
```

**Also update vendor profile endpoint to invalidate cache:**

Add to `backend/src/modules/vendor/api/profile.py`:

```python
from src.modules.customer.api.vendors import invalidate_vendor_cache

# In the update profile endpoint, after successful update:
invalidate_vendor_cache()
```

---

### 1.6 Implement Optimistic UI for Order Actions

**Task:** Update UI immediately on user action, revert on failure

#### Example: Accept Order (Vendor Dashboard)

**File:** `frontend/app/vendor/components/orders/OrderTableRow.tsx` (or equivalent)

**Pattern:**

```typescript
const handleAcceptOrder = async (orderId: string) => {
  // 1. OPTIMISTIC UPDATE - Update UI immediately
  setOrders(prev => prev.map(order => 
    order.id === orderId 
      ? { ...order, status: 'accepted', _pending: true } 
      : order
  ));
  
  try {
    // 2. Make API call
    await api.vendor.acceptOrder(orderId);
    
    // 3. SUCCESS - Remove pending state
    setOrders(prev => prev.map(order => 
      order.id === orderId 
        ? { ...order, _pending: false } 
        : order
    ));
    
    toast.success('Order accepted');
  } catch (error) {
    // 4. FAILURE - Revert to previous state
    setOrders(prev => prev.map(order => 
      order.id === orderId 
        ? { ...order, status: 'pending', _pending: false } 
        : order
    ));
    
    toast.error('Failed to accept order. Please try again.');
  }
};
```

**Apply to:**

- Accept order
- Deliver order
- Cancel order
- Add to cart
- Remove from cart
- Update cart quantity

---

### 1.7 Add Cache-Control Headers for Vendor API

**Task:** Allow Vercel Edge to cache vendor responses

**File:** `backend/src/modules/customer/api/vendors.py`

**Add to discover_vendors endpoint:**

```python
from fastapi.responses import JSONResponse

@router.get("/vendors")
async def discover_vendors(...):
    # ... existing code ...
    
    # Return with cache headers
    response = JSONResponse(content=[v.dict() for v in response])
    response.headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=600"
    return response
```

**Headers Explained:**

- `public` - Can be cached by CDN
- `s-maxage=300` - CDN caches for 5 minutes
- `stale-while-revalidate=600` - Serve stale for 10 min while fetching fresh

---

## Phase 2: Azure Migration (Week 2-3)

### 2.1 Prerequisites

**Azure Account Setup:**

1. Sign up at [Azure for Students](https://azure.microsoft.com/en-us/free/students/)
2. Verify student status
3. Receive $100 credits
4. Access 12-month free tier services

**Required Tools:**

```bash
# Install Azure CLI
brew install azure-cli

# Login
az login

# Set subscription
az account set --subscription "Azure for Students"
```

---

### 2.2 Resource Group Setup

```bash
# Create resource group in Central India
az group create \
  --name thelsc-rg \
  --location centralindia
```

---

### 2.3 PostgreSQL Setup (Free Tier)

#### Option A: Azure PostgreSQL (Native) - REQUIRED

**Reason: Neon.tech does not currently support the India region.**

**Benefits:**

- Co-located with backend (Central India)
- Backups included (7-day retention)
- Free for 12 months (Student Account)

#### Option B: Azure PostgreSQL (Native)

**Good integration, but expensive after 12 months**

```bash
# Create PostgreSQL Flexible Server (B1ms - free tier 12 months)
az postgres flexible-server create \
  --resource-group thelsc-rg \
  --name thelsc-db \
  --location centralindia \
  --admin-user thelscadmin \
  --admin-password "<STRONG_PASSWORD>" \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --storage-size 32 \
  --version 15
```

---

### 2.4 Redis Setup (Free Tier)

#### Option A: Azure Redis (12-month free tier)

```bash
# Create Redis Cache (C0 - free tier, 250MB)
az redis create \
  --resource-group thelsc-rg \
  --name thelsc-cache \
  --location centralindia \
  --sku Basic \
  --vm-size c0

# Get connection string
az redis list-keys \
  --resource-group thelsc-rg \
  --name thelsc-cache
```

#### Option B: Upstash (Alternative - Free Tier)

If Azure free tier is exhausted:

1. Sign up at [upstash.com](https://upstash.com)
2. Create Redis database in **AWS Mumbai (ap-south-1)**
3. Free tier includes:
   - 10,000 commands/day
   - 100MB storage
   - REST API access

---

### 2.5 App Service Setup (Student Credits)

```bash
# Create App Service Plan (B1 - ~$13/month)
az appservice plan create \
  --resource-group thelsc-rg \
  --name thelsc-plan \
  --location southeastasia \
  --sku B1 \
  --is-linux

# Create Web App (Python 3.11)
az webapp create \
  --resource-group thelsc-rg \
  --plan thelsc-plan \
  --name thelsc-backend \
  --runtime "PYTHON:3.11"

# Configure environment variables
az webapp config appsettings set \
  --resource-group thelsc-rg \
  --name thelsc-backend \
  --settings \
    ENVIRONMENT=production \
    DATABASE_URL="postgresql+asyncpg://..." \
    REDIS_URL="rediss://..." \
    ALLOWED_ORIGINS="https://thelsc.vercel.app" \
    CLERK_JWKS_URL="..." \
    SECRET_KEY="..."

# Configure startup command
az webapp config set \
  --resource-group thelsc-rg \
  --name thelsc-backend \
  --startup-file "uvicorn src.core.server:app --host 0.0.0.0 --port 8000"
```

---

### 2.6 Database Migration

#### Step 1: Export from Supabase

```bash
# Using pg_dump from Supabase
pg_dump \
  --host=<supabase-host> \
  --port=5432 \
  --username=postgres \
  --dbname=postgres \
  --format=custom \
  --file=thelsc_backup.dump
```

#### Step 2: Import to Azure/Neon

```bash
# Restore to new database
pg_restore \
  --host=<azure-host> \
  --port=5432 \
  --username=thelscadmin \
  --dbname=tiffin \
  --no-owner \
  --no-privileges \
  thelsc_backup.dump
```

---

### 2.7 Deploy Backend to Azure

**Using GitHub Actions:**

Create `.github/workflows/azure-deploy.yml`:

```yaml
name: Deploy Backend to Azure

on:
  push:
    branches: [main]
    paths:
      - 'backend/**'

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      
      - name: Install dependencies
        run: |
          cd backend
          pip install -r requirements.txt
      
      - name: Deploy to Azure
        uses: azure/webapps-deploy@v3
        with:
          app-name: thelsc-backend
          publish-profile: ${{ secrets.AZURE_PUBLISH_PROFILE }}
          package: ./backend
```

---

### 2.8 Update Frontend Configuration

**File:** `frontend/.env.local`

```env
# Update API URL to point to Azure
NEXT_PUBLIC_API_URL=https://thelsc-backend.azurewebsites.net
```

**File:** `frontend/src/lib/api/client.ts`

Update fallback URL:

```typescript
// 3. Safety Fallback for Production
return 'https://thelsc-backend.azurewebsites.net';
```

---

### 2.9 DNS/CORS Configuration

**Update Azure CORS:**

```bash
az webapp cors add \
  --resource-group thelsc-rg \
  --name thelsc-backend \
  --allowed-origins \
    https://thelsc.vercel.app \
    https://thelsc-mvp.vercel.app
```

---

## Phase 3: Performance Optimization (Week 4)

### 3.1 Implement Redis Caching

**File:** `backend/src/shared/utils/redis_cache.py`

```python
"""
Redis Cache Utility

Provides simple caching primitives for hot data:
- Vendor lists
- Menu items
- User sessions
- Rate limiting
"""

import json
import logging
from typing import Optional, Any
from datetime import timedelta
import redis.asyncio as redis
import os

logger = logging.getLogger(__name__)

# Redis connection
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
redis_client: Optional[redis.Redis] = None


async def get_redis() -> redis.Redis:
    """Get or create Redis connection."""
    global redis_client
    if redis_client is None:
        redis_client = redis.from_url(REDIS_URL, decode_responses=True)
    return redis_client


async def cache_get(key: str) -> Optional[Any]:
    """Get value from cache."""
    try:
        client = await get_redis()
        value = await client.get(key)
        if value:
            return json.loads(value)
        return None
    except Exception as e:
        logger.warning(f"Redis GET error for key {key}: {e}")
        return None


async def cache_set(key: str, value: Any, ttl_seconds: int = 300) -> bool:
    """Set value in cache with TTL."""
    try:
        client = await get_redis()
        await client.setex(key, ttl_seconds, json.dumps(value))
        return True
    except Exception as e:
        logger.warning(f"Redis SET error for key {key}: {e}")
        return False


async def cache_delete(key: str) -> bool:
    """Delete key from cache."""
    try:
        client = await get_redis()
        await client.delete(key)
        return True
    except Exception as e:
        logger.warning(f"Redis DELETE error for key {key}: {e}")
        return False


async def cache_delete_pattern(pattern: str) -> int:
    """Delete all keys matching pattern."""
    try:
        client = await get_redis()
        keys = await client.keys(pattern)
        if keys:
            return await client.delete(*keys)
        return 0
    except Exception as e:
        logger.warning(f"Redis DELETE PATTERN error for {pattern}: {e}")
        return 0
```

---

### 3.2 Implement Rate Limiting

**File:** `backend/src/shared/utils/rate_limiter.py`

```python
"""
Rate Limiter using Redis

Implements sliding window rate limiting:
- Anonymous users: 30 requests/minute
- Authenticated users: 100 requests/minute
- Premium users: 500 requests/minute
"""

import logging
from typing import Optional
from datetime import datetime
import redis.asyncio as redis
import os

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

# Rate limit tiers (requests per minute)
RATE_LIMITS = {
    "anonymous": 30,
    "authenticated": 100,
    "premium": 500,
}


async def check_rate_limit(
    identifier: str,
    tier: str = "anonymous",
    window_seconds: int = 60
) -> tuple[bool, int, int]:
    """
    Check if request is within rate limit.
    
    Returns:
        (allowed: bool, remaining: int, reset_in: int)
    """
    try:
        client = redis.from_url(REDIS_URL, decode_responses=True)
        limit = RATE_LIMITS.get(tier, RATE_LIMITS["anonymous"])
        key = f"ratelimit:{tier}:{identifier}"
        
        # Increment counter
        count = await client.incr(key)
        
        # Set expiry on first request
        if count == 1:
            await client.expire(key, window_seconds)
        
        # Get TTL for reset time
        ttl = await client.ttl(key)
        
        allowed = count <= limit
        remaining = max(0, limit - count)
        
        await client.close()
        
        return (allowed, remaining, ttl)
        
    except Exception as e:
        logger.warning(f"Rate limit check failed: {e}")
        # Fail open - allow request if Redis is down
        return (True, 999, 60)


# FastAPI Dependency
from fastapi import Request, HTTPException

async def rate_limit_dependency(request: Request):
    """FastAPI dependency for rate limiting."""
    # Get identifier (user ID or IP)
    user = getattr(request.state, "user", None)
    
    if user:
        identifier = str(user.id)
        tier = "premium" if getattr(user, "is_premium", False) else "authenticated"
    else:
        identifier = request.client.host if request.client else "unknown"
        tier = "anonymous"
    
    allowed, remaining, reset_in = await check_rate_limit(identifier, tier)
    
    # Add headers
    request.state.rate_limit_remaining = remaining
    request.state.rate_limit_reset = reset_in
    
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded. Try again in {reset_in} seconds."
        )
```

**Apply to routes:**

```python
from src.shared.utils.rate_limiter import rate_limit_dependency

@router.get("/vendors", dependencies=[Depends(rate_limit_dependency)])
async def discover_vendors(...):
    ...
```

---

### 3.3 Implement Connection Pooling (Post-Migration)

Once on Azure PostgreSQL (without PgBouncer), update database.py:

```python
# For Azure PostgreSQL (no PgBouncer)
if "postgres" in DATABASE_URL and not IS_USING_PGBOUNCER:
    engine_kwargs = {
        "echo": False,
        "pool_size": 5,  # Maintain 5 connections
        "max_overflow": 10,  # Allow up to 15 total
        "pool_pre_ping": True,  # Verify connections before use
        "pool_recycle": 300,  # Recycle connections every 5 min
    }
```

---

## Phase 4: Future Enhancements (When Scaling)

These are S-Tier optimizations for when you have real users and traffic:

### 4.1 Read Replicas (When > 1000 users)

**Concept:** Deploy PostgreSQL read replicas in different regions
**Benefit:** Users read from nearest database

```text
User (India) → Read Replica (Mumbai) → Reads
User (India) → Primary (Singapore) → Writes
```

### 4.2 CDC with Debezium (When events matter)

**Concept:** Capture database changes and stream to event queue
**Benefit:** Decoupled, reliable async processing

```text
Write to DB → WAL → Debezium → Kafka → Workers
```

### 4.3 Edge Caching with Cloudflare Workers (When global)

**Concept:** Run lightweight compute at the edge
**Benefit:** Sub-50ms responses globally

### 4.4 Full-Text Search (When search is slow)

**Concept:** Use Elasticsearch/Meilisearch for search
**Benefit:** Complex queries without killing Postgres

---

## Critical Gaps Identified (Must Address)

### Gap 1: Database Backups 🔴 CRITICAL

**Status:** ✅ RESOLVED (Session 3) - Automated GitHub Actions backup implemented

**Risk:** Data loss from accidental deletion, corruption, or migration failures.

**🔴 CRITICAL DISCOVERY (Session 3):**

| Platform | Automatic Backups | Retention | Point-in-Time Recovery |
| ---------- | ------------------- | ----------- | ---------------------- |
| **Supabase Free** | ❌ **NONE** | N/A | ❌ No |
| Supabase Pro ($25/mo) | ✅ Daily | 7 days | ✅ Yes |
| Neon.tech Free | ✅ Continuous | 7 days | ✅ Yes |
| Azure PostgreSQL | ✅ Daily | 7-35 days | ✅ Yes |

> ⚠️ **Supabase Free tier has NO backups!** This was a critical discovery in Session 3.

### Solution Implemented: GitHub Actions Automated Weekly Backup

Rather than migrating to Neon (adds latency risk, migration complexity), we implemented automated backups:

```yaml
# .github/workflows/db-backup.yml
name: Weekly Database Backup

on:
  schedule:
    - cron: '0 22 * * 0'  # Every Sunday 3:30 AM IST (22:00 UTC)
  workflow_dispatch:  # Manual trigger

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - name: Backup Database
        run: |
          PGPASSWORD=${{ secrets.SUPABASE_DB_PASSWORD }} \
          pg_dump -h ${{ secrets.SUPABASE_DB_HOST }} \
                  -U postgres \
                  -d postgres \
                  --no-owner \
                  --no-acl \
                  -F c \
                  -f backup_$(date +%Y%m%d).dump
          
      - name: Upload to GitHub Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: db-backup-${{ github.run_id }}
          path: "*.dump"
          retention-days: 30
```

**Benefits:**

- ✅ Automated (no manual labor)
- ✅ Weekly backups retained for 30 days
- ✅ No migration needed
- ✅ Can restore anytime via `pg_restore`
- ✅ Zero cost (GitHub Actions free tier)

**Future Migration Path:**

- When revenue reaches ~$50/mo → Upgrade to Supabase Pro ($25/mo) for built-in backups
- Migration to Neon only if Supabase has reliability issues

---

### Gap 2: API Versioning 🔴 CRITICAL (Mobile App Coming)

**Status:** No API versioning in place.

**Risk:** Mobile app updates are not instant like web deploys. Breaking API changes will crash old app versions.

**Solution:** Implement URL-based versioning

**Implementation:**

```python
# backend/src/core/server.py

# Create versioned routers
from fastapi import APIRouter

# Version 1 API (current)
api_v1 = APIRouter(prefix="/api/v1")
api_v1.include_router(auth_router, prefix="/auth", tags=["Auth"])
api_v1.include_router(vendor_router, prefix="/vendor", tags=["Vendor"])
api_v1.include_router(customer_router, prefix="/customer", tags=["Customer"])
api_v1.include_router(notifications_router, prefix="/notifications", tags=["Notifications"])

# Mount versioned API
app.include_router(api_v1)

# Keep legacy routes for backward compatibility (deprecated)
app.include_router(auth_router)  # Will be removed in v2
app.include_router(vendor_router)
app.include_router(customer_router)
```

**Versioning Strategy:**

- **v1:** Current API (stable, production)
- **v2:** Future breaking changes
- **Deprecation policy:** Support old version for 6 months after new version

---

### Gap 3: Security Headers 🟡 HIGH

**Status:** No security headers configured.

**Risk:** XSS, clickjacking, MIME-type attacks.

**Implementation:**

```python
# backend/src/core/middleware.py
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi import Request

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        
        # Prevent clickjacking
        response.headers["X-Frame-Options"] = "DENY"
        
        # Prevent MIME-type sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"
        
        # XSS protection (legacy but still useful)
        response.headers["X-XSS-Protection"] = "1; mode=block"
        
        # Referrer policy
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        
        # HSTS (only if using HTTPS)
        if request.url.scheme == "https":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        
        return response
```

Register in `server.py`:

```python
from src.core.middleware import SecurityHeadersMiddleware
app.add_middleware(SecurityHeadersMiddleware)
```

---

### Gap 4: Graceful Degradation 🟡 HIGH

**Status:** If Redis/Database fails, entire app crashes.

**Risk:** Single points of failure take down everything.

**Principle:** Fail gracefully, not catastrophically.

**Implementation Pattern:**

```python
# Example: Graceful cache fallback
async def get_vendors_with_fallback():
    # Try cache first
    try:
        cached = await redis.get("vendors")
        if cached:
            return json.loads(cached)
    except Exception as e:
        logger.warning(f"Redis unavailable: {e}")
        # Continue to database, don't crash
    
    # Fallback to database
    return await fetch_vendors_from_db()

# Example: Rate limiting fail-open
async def check_rate_limit(identifier: str) -> bool:
    try:
        count = await redis.incr(f"ratelimit:{identifier}")
        return count <= 100
    except Exception:
        # Redis down - allow request (fail open)
        # Better to serve users than block them
        logger.warning("Rate limiter unavailable - failing open")
        return True
```

---

### Gap 5: Testing Strategy 🟡 MEDIUM

**Status:** Tests directory exists but coverage unknown.

**Action Items:**

1. Add `pytest-cov` for coverage reporting
2. Set minimum coverage threshold (60%)
3. Focus tests on critical paths:
   - Authentication flow
   - Order creation/status updates
   - Payment flows (future)

**Update requirements.txt:**

```text
pytest>=7.0.0
pytest-asyncio>=0.21.0
pytest-cov>=4.0.0
httpx>=0.24.0
```

**Run with coverage:**

```bash
pytest --cov=src --cov-report=html tests/
```

---

### Gap 6: Render vs Azure Pricing Clarification 🟢 INFORMATIONAL

**Key Insight:** Azure App Service B1 is a **fixed monthly cost** (~$13/month), not usage-based.

| Tier | Type | Cost | Best For |
| ------ | ------ | ------ | ---------- |
| Azure F1 (Free) | Free | $0 | ❌ Has cold starts, like Render free |
| Azure B1 (Basic) | **Fixed** | $13/mo | ✅ Always-on, no cold starts |
| Render Free | Free | $0 | ❌ Cold starts after 15 min |
| Render Starter | Fixed | $7/mo | ✅ Always-on, cheaper |

**Cost-Optimized Recommendation:**

| Service | Provider | Monthly Cost |
| --------- | ---------- | -------------- |
| Backend | Render Starter | $7 |
| Database | Neon.tech | $0 |
| Redis | Upstash | $0 |
| Frontend | Vercel | $0 |
| **Total** | | **$7/month = $84/year** |

Note: This is NOT using Azure credits. If you want to use Azure credits:

| Service | Provider | Monthly Cost |
| --------- | ---------- | -------------- |
| Backend | Azure App Service B1 | $13 (credits) |
| Database | Neon.tech | $0 |
| Redis | Upstash | $0 |
| **Total** | | **$13/month = $156/year** |

Azure credits cover $100, out-of-pocket: ~$56/year.

---

## Success Metrics

### Performance Targets

| Metric | Current | Phase 1 Target | Phase 2 Target | Phase 3 Target |
| -------- | --------- | ---------------- | ---------------- | ---------------- |
| TTFB | 2.55s | 1.5s | 500ms | 200ms |
| FCP | 2.85s | 2.0s | 1.5s | 1.0s |
| LCP | 3.93s | 3.0s | 2.5s | 2.0s |
| CLS | 0.31 | 0.15 | 0.1 | <0.1 |
| RES Score | 62 | 70 | 80 | 90+ |
| Vendor Search | 5s | 2s | 500ms | 200ms |

### Monitoring

**Set up monitoring for:**

- API response times (P50, P95, P99)
- Database query times
- Redis hit/miss ratio
- Error rates (4xx, 5xx)
- Cold start occurrences

**Tools:**

- Azure Monitor (free basic tier)
- Vercel Analytics (already integrated)
- Application Insights (optional)

---

## Risk Assessment

| Risk | Probability | Impact | Mitigation |
| ------ | ------------- | -------- | ------------ |
| Azure free tier exhausted | Medium | High | Monitor usage, have Neon/Upstash backup |
| Database migration data loss | Low | Critical | Test backup/restore before migration |
| Cache invalidation bugs | Medium | Medium | Implement cache versioning |
| Breaking changes during migration | Medium | High | Keep Render as fallback until verified |
| Redis downtime | Low | Medium | Fail-open rate limiting |
| API breaking mobile app | High | High | Implement API versioning before mobile launch |
| Security vulnerability | Low | Critical | Add security headers, regular audits |

---

## Rollback Strategy

### Phase 1 (Code Changes)

- All changes are in version control
- Can revert with `git revert`

### Phase 2 (Azure Migration)

- Keep Render deployment active during migration
- Test Azure thoroughly before switching DNS
- Keep Supabase data intact for 2 weeks

### Phase 3 (Optimizations)

- Feature flag caching improvements
- Gradual rollout with monitoring

---

## Checklist

### Phase 1: Immediate Wins

- [ ] Remove `next-pwa` dependency
- [ ] Remove `lucide-react` dependency
- [ ] Reduce token timeout to 2s
- [x] Reduce database timeouts ✅ (30s/15s - Session 2)
- [x] Disable SQL echo logging ✅ (Session 2)
- [x] Add `query_cache_size=0` for PgBouncer compatibility ✅ (Session 2)
- [ ] Add vendor discovery caching
- [ ] Implement optimistic UI for order actions
- [ ] Add Cache-Control headers
- [ ] Add timing middleware (X-Response-Time header)
- [ ] Add security headers middleware

### Phase 1.5: Critical Gaps (Before Mobile Launch)

- [ ] Implement API versioning (`/api/v1/`)
- [x] Set up automated database backups ✅ (GitHub Actions - Session 3)
- [ ] Test database restore procedure
- [ ] Add graceful degradation for Redis failures
- [ ] Set up Sentry error tracking
- [ ] Set up Checkly uptime monitoring

### Phase 1.6: Database Security (Session 3)

- [x] Add `fcm_token` column to users table ✅
- [x] Enable RLS on all tables except `users` ✅
- [x] Create restrictive RLS policies ✅
- [ ] Enable RLS on `users` table (blocked - lock timeout)
- [ ] Add cascade delete rules to foreign keys
- [x] Optimize notification polling (disabled when SSE connected) ✅

### Phase 2: Infrastructure (On Hold)

> **Decision (Session 3):** Stay on current Supabase + Render setup. Migration only if:
>
> - Supabase has reliability issues
> - Revenue justifies Supabase Pro ($25/mo)

- [ ] ~~Create Azure account + verify student status~~ (Not needed now)
- [ ] ~~Set up PostgreSQL (free tier or Neon)~~ (Staying on Supabase)
- [ ] ~~Set up Redis (free tier or Upstash)~~ (Using existing Render Redis)
- [ ] Consider Render Starter ($7/mo) when budget allows
- [ ] Monitor Supabase performance and reliability

### Phase 3: Performance Optimization

- [ ] Implement Redis caching utility
- [ ] Implement rate limiting (Redis-based, fail-open)
- [ ] Add monitoring dashboards
- [ ] Achieve 90+ RES score on Vercel

### Phase 4: Mobile App Preparation

- [ ] Finalize API versioning
- [ ] Document all endpoints for mobile team
- [ ] Add mobile-specific push notification handling
- [ ] Load test with expected mobile traffic patterns

---

## Session Log

| Session | Date | Key Accomplishments |
| --------- | ------ | --------------------- |
| 1 | 2026-01-17 | Initial analysis, identified root causes |
| 2 | 2026-01-18 | Fixed InvalidSQLStatementNameError, PgBouncer config, auth timeouts |
| 3 | 2026-01-22 | RLS policies, backup strategy, polling optimization, this doc update |

---

*Document created: 2026-01-18*  
*Last updated: 2026-01-22*
