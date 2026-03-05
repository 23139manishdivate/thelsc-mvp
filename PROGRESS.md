# TheLSC MVP - Implementation Progress Tracker

## Context Feeder for New Chat Sessions

**Purpose**: This file tracks implementation progress, decisions made, and provides context for new chat sessions. Always update this file at the end of each development session.

---

## Quick Status

| Field | Value |
| --- | --- |
| **Last Updated** | 2026-01-28 23:50 IST |
| **Current Phase** | Phase 3 Complete - Ready for Mobile |
| **Overall Progress** | █████████▓ 95% |
| **Next Action** | Begin Phase 4 (Mobile API) |
| **Blocking Issue** | None |
| **Key Decision** | Skipped Alembic; Optimized Azure Backend/DB (Redis + Pooling) |

---

## Project Overview

**TheLSC** (The Local Supply Chain) is a tiffin/meal delivery management system connecting home-based food vendors with customers.

### Tech Stack

- **Frontend**: Next.js 16, React 19, Tailwind CSS 4, TypeScript
- **Backend**: FastAPI, Python 3.11, SQLAlchemy 2.0 (async)
- **Database**: PostgreSQL (Supabase, migrating to Azure/Neon)
- **Cache**: Redis (underutilized, planning expansion)
- **Auth**: Clerk
- **Hosting**: Vercel (frontend), Render (backend, planning migration)

### Current Pain Points (Why We're Here)

1. **Vercel RES Score: 62/100** - Needs to be 90+
2. **TTFB: 2.55 seconds** - Should be <200ms
3. **Vendor search: 5+ seconds** - Should be <500ms
4. **Render cold starts** - Backend sleeps after 15 min inactivity
5. **No API caching** - Every request hits database
6. **Mobile app coming** - Backend must be fast and stable

---

## Key Documents

| Document | Purpose | Location |
| --- | --- | --- |
| **ACTION_PLAN.md** | Complete implementation roadmap | `/ACTION_PLAN.md` |
| **ARCHITECTURE.md** | Backend DDD structure | `/ARCHITECTURE.md` |
| **FRONTEND_ARCHITECTURE.md** | Frontend structure | `/FRONTEND_ARCHITECTURE.md` |
| **systems-engineering.md** | Architectural principles reference | `/systems-engineering.md` |
| **PROGRESS.md** | This file - session tracking | `/PROGRESS.md` |

---

## Decisions Made

### Infrastructure Decisions

| Decision | Choice | Rationale | Date |
| --- | --- | --- | --- |
| Docker needed? | **NO** (for now) | App Service supports native Python, Docker adds cold start latency | 2026-01-18 |
| Kubernetes needed? | **NO** | Massive overkill, min AKS node = $50/mo, no users yet | 2026-01-18 |
| CI/CD platform | **GitHub Actions** | Free tier (2000 min/mo), already using GitHub | 2026-01-18 |
| Backend hosting | **Azure App Service (B1)** | Always-on, student credits, India region for low latency | 2026-01-24 |
| Database | **Neon.tech** | AWS Mumbai (low latency), Free Tier includes backups/history | 2026-01-24 |
| Redis provider | **Upstash** (free) | Free tier 10k req/day is sufficient | 2026-01-18 |
| Icon library | **@tabler/icons-react** | Migration deferred, keeping lucide-react for now | 2026-01-24 |
| PWA implementation | **Manual** (keep) | next-pwa unused, can be removed | 2026-01-18 |

### Cost Decisions

| Option | Annual Cost | Coverage |
| --- | --- | --- |
| **Recommended**: Render Starter + Neon + Upstash | $84/year | Out-of-pocket |
| **Azure-first**: Azure B1 + Neon + Upstash | $156/year | $100 credits + $56 OOP |

### API Design Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| API versioning | URL-based (`/api/v1/`) | Mobile app coming, need backward compatibility |
| Rate limiting strategy | Fail-open | Better to serve users than block them if Redis down |
| Caching strategy | In-memory + Redis + Edge | Layered caching for different needs |

---

## Implementation Phases

### Phase 0: Planning ✅ COMPLETE

- [x] Analyze codebase and identify issues
- [x] Review Vercel Speed Insights
- [x] Create ACTION_PLAN.md
- [x] Add DevOps/CI/CD section
- [x] Identify critical gaps
- [x] Create PROGRESS.md

### Phase 1: Immediate Wins 🔄 IN PROGRESS

- [x] Reduce database timeouts (120s/60s → 30s/15s) ✅ Session 2
- [x] Disable SQL echo logging ✅ Session 2
- [x] Add query_cache_size=0 for PgBouncer ✅ Session 2 (CRITICAL FIX)
- [x] Add scheduler retry logic ✅ Session 2
- [x] Fix auth timeout error handling (503 vs 401) ✅ Session 2
- [x] Add fcm_token column to push_subscriptions ✅ Session 3 (CRITICAL FIX)
- [x] Enable RLS on all tables (except users - timeout issue) ✅ Session 3
- [x] Create restrictive RLS policies (USING(false) for writes) ✅ Session 3
- [x] Reduce notification polling (disable when SSE connected) ✅ Session 3
- [x] Remove `next-pwa` dependency ✅ Session 4 (262 packages removed!)
- [ ] Remove `lucide-react` dependency ❌ DEFERRED (48 files use it, needs migration)
- [x] Reduce token timeout (5s → 2s) ✅ Session 4
- [x] Add vendor discovery caching (5-min TTL) ✅ Session 4
- [x] Implement optimistic UI for order actions ✅ Session 5
- [x] Add Cache-Control headers ✅ Session 4 (s-maxage=300, stale-while-revalidate)
- [x] Add timing middleware (X-Request-ID, X-Response-Time) ✅ Session 4
- [x] Add security headers middleware ✅ Session 4

### Phase 1.5: Critical Gaps 🔄 IN PROGRESS

- [x] Implement API versioning (`/api/v1/`) ✅ Session 4
- [x] ~~Verify database backups~~ 🔴 **NOT AVAILABLE on Supabase Free!**
- [ ] **Set up manual backup script** (interim solution)
- [ ] **Migrate to Neon.tech** (has backups on free tier)
- [ ] Test restore procedure
- [ ] Add graceful degradation
- [x] Set up Sentry (error tracking) ✅ Session 4 (10% trace sampling)
- [ ] Set up Checkly (uptime monitoring)

### Phase 1.6: Database Hardening ✅ COMPLETE

- [x] Enable RLS on `users` table ✅ Session 5 (RLS already enabled in Supabase)
- [x] Add policy for `users` table ✅ Session 5 (restrictive policy added 2026-01-23 21:15 IST)
- [x] Add cascade delete rules to foreign keys ✅ Session 4 (migration file ready)
  - [x] `vendors.user_id` → `users.id` ON DELETE CASCADE
  - [x] `customer_profiles.user_id` → `users.id` ON DELETE CASCADE
  - [x] `orders.customer_id` → `users.id` ON DELETE SET NULL
  - [x] `orders.vendor_id` → `vendors.id` ON DELETE RESTRICT
  - [x] `order_items.order_id` → `orders.id` ON DELETE CASCADE
  - [x] `notifications.user_id` → `users.id` ON DELETE CASCADE
- [ ] Add statement timeout at database level (30s)
- [ ] Test cascade deletes in development
- [ ] **Run migration 007 in Supabase SQL Editor**

### Phase 2: Migration ⏳ NOT STARTED

- [ ] Set up new hosting (Render Starter or Azure)
- [ ] Set up database (Neon or Azure PostgreSQL) ← **Neon recommended (free backups!)**
- [ ] Set up Redis (Upstash or Azure Redis)
- [ ] Migrate data
- [ ] Deploy and test
- [ ] Switch traffic

### Phase 3: Optimization ⏳ NOT STARTED

- [ ] Redis caching utility (extend existing redis_pubsub.py)
- [ ] Rate limiting (Redis-based, fail-open strategy)
- [ ] Connection pooling optimization
- [ ] Monitoring dashboards
- [ ] Add Alembic for database migrations

### Phase 4: Mobile Preparation 🟡 PARTIALLY STARTED

- [x] Finalize API versioning ✅ Session 4 (`/api/v1/*` routes ready)
- [ ] Document endpoints
- [ ] Load testing
- [ ] Add business logic edge case handling:
  - [ ] Order cancellation time window
  - [ ] Duplicate order prevention
  - [ ] Notification deduplication

---

## Session Logs

### Session 1: 2026-01-18 (Planning Session)

**Duration**: ~2 hours  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- User shared Vercel Speed Insights screenshot (RES: 62)
- User shared `systems-engineering.md` - architectural principles from YouTube video
- User mentioned Azure student credits ($100/year)
- Supabase DB already migrated to Singapore (same region as Render backend)
- Mobile app development is underway

**Work Completed**:

1. Analyzed entire codebase structure
2. Identified 7 root causes for performance issues:
   - Render cold starts
   - NullPool connection strategy
   - No API caching
   - Missing optimistic UI
   - Underutilized Redis
   - Dead dependencies
   - 5-second token timeout
3. Created comprehensive ACTION_PLAN.md (~1800 lines)
4. Added DevOps section (Docker/K8s/CI/CD analysis)
5. Added observability stack (Sentry, Checkly, etc.)
6. Identified 6 critical gaps:
   - Database backups
   - API versioning (critical for mobile)
   - Security headers
   - Graceful degradation
   - Testing strategy
   - Pricing clarification
7. Created PROGRESS.md for session continuity

**Key Discoveries**:

1. `database.py` uses `NullPool` - creates new connection per request
2. `database.py` has `echo: True` - logs every SQL statement (performance killer)
3. `next-pwa` is installed but unused (manual PWA implementation)
4. Both `lucide-react` and `@tabler/icons-react` installed (duplicate)
5. Token timeout is 5 seconds (too long for cached tokens)
6. No security headers middleware exists
7. No API versioning (problem for upcoming mobile app)

**Decisions Made**:

- Use Render Starter ($7/mo) OR Azure B1 ($13/mo) - both always-on
- Use Neon.tech for PostgreSQL (free, has connection pooling)
- Use Upstash for Redis (free tier)
- Keep Vercel for frontend
- Implement URL-based API versioning before mobile launch
- Remove next-pwa and lucide-react
- Add Sentry for error tracking (free tier)
- Add Checkly for uptime monitoring (free tier)

**Files Created**:

- `/ACTION_PLAN.md` - Complete implementation roadmap
- `/PROGRESS.md` - This file

**Files to Modify (Next Session)**:

- `frontend/package.json` - Remove dead dependencies
- `frontend/src/lib/api/client.ts` - Reduce token timeout
- `backend/src/core/database.py` - Reduce timeouts, disable echo
- `backend/src/modules/customer/api/vendors.py` - Add caching
- `backend/src/core/middleware.py` - Add timing + security middlewares
- `backend/src/core/server.py` - Register middlewares, add Sentry

**Next Steps**:

1. Execute Phase 1: Immediate Wins
2. Test changes locally
3. Deploy to current infrastructure
4. Measure improvement in Vercel Speed Insights

---

### Session 2: 2026-01-19 (Critical Bug Fixes)

**Duration**: ~1 hour  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- User shared `errors-fix.md` - ChatGPT conversation about production errors
- Live website (thelsc.in) was breaking with timeouts
- Render logs showed repeated `InvalidSQLStatementNameError` every 60 seconds
- Decision made: Moving forward with Azure, will use DigitalOcean/Heroku after credits expire
- User confirmed cron job pings server every 5 seconds (cold starts not the issue)

**Production Errors Analyzed**:

1. `InvalidSQLStatementNameError: prepared statement "__asyncpg_stmt_7__" does not exist`
   - Happening in scheduler every minute
   - Related to PgBouncer transaction mode
2. `Authentication failed: TimeoutError`
   - JWKS fetch timing out
   - Incorrectly returning 401 instead of 503
3. Repeated ROLLBACKs and 401 errors

**Root Cause Discovery** 🔴 CRITICAL:

- SQLAlchemy logs showed `[cached since 3286s ago]` - 55 minutes of query caching!
- Even though `statement_cache_size=0` was set for asyncpg
- **SQLAlchemy has its OWN query cache** separate from asyncpg
- This was causing prepared statement references to persist across PgBouncer connection rotations
- **FIX**: Add `query_cache_size=0` to the engine kwargs

**ChatGPT Analysis Review**:

- ✅ Correctly identified prepared statement + PgBouncer conflict
- ✅ Correctly identified auth timeout issues
- ⚠️ Missed the SQLAlchemy query_cache_size issue (only mentioned asyncpg)
- ❌ Suggested separate pool for scheduler - not needed with NullPool
- ✅ Retry logic suggestion was good

**Fixes Implemented**:

1. **database.py**:
   - Added `query_cache_size=0` to engine_kwargs (CRITICAL)
   - Changed `echo=True` to `echo=False` (stop log spam)
   - Reduced `command_timeout` from 120s to 30s
   - Reduced `timeout` from 60s to 15s

2. **scheduled_notifications.py**:
   - Added retry logic (3 retries with backoff) for scheduler
   - Specifically catches prepared statement errors
   - Prevents log spam from repeated failures

3. **clerk_auth.py**:
   - Fixed error handling to distinguish TimeoutError (503) from auth failures (401)
   - Network errors now return 503 Service Unavailable instead of 401

**Files Modified**:

- `backend/src/core/database.py`
- `backend/src/modules/notifications/services/scheduled_notifications.py`
- `backend/src/modules/users/clerk_auth.py`

**Key Decisions Made**:

- Confirmed Azure B1 as hosting choice (~7.5 months with $100 credits)
- After credits expire: DigitalOcean ($200/2yr) or Heroku ($13/mo/2yr) via GitHub Student Pack
- Keep Supabase for now, reconsider during Azure migration

**Next Steps**:

1. Deploy these fixes to Render
2. Monitor logs for disappearance of prepared statement errors
3. Continue with remaining Phase 1 items (caching, dependencies, etc.)

---

### Session 3: 2026-01-22 (Database Security & Performance Deep Dive)

**Duration**: ~3 hours  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- User reported FCM push notifications failing due to missing `fcm_token` column
- Supabase Security Advisor showing critical RLS warnings
- Query Performance showing slow queries (47% time consumed by one query)
- PostgreSQL logs showing lock contention and statement cancellations
- Render logs showing excessive polling requests every 5 seconds

**Critical Discoveries**:

1. **Missing `fcm_token` Column**:
   - `push_subscriptions` table was missing the `fcm_token` column
   - This caused all mobile push notifications to fail silently
   - Created migration: `001_critical_fcm_token_fix.sql`

2. **RLS Not Enabled**:
   - Row-Level Security was NOT enabled on ANY table in `public` schema
   - Data was completely exposed to anyone with Supabase anon/authenticated keys
   - All tables except `users` now have RLS enabled

3. **Users Table Lock Timeout**:
   - Enabling RLS on `users` table causes "Query read timeout"
   - Root cause: Heavy auth queries + lock contention from multiple connections
   - Solution: Try at low-traffic time (3-4 AM IST)

4. **Overly Permissive Policies**:
   - Initial fix used `USING (true)` for all operations (Security Advisor warning)
   - Replaced with restrictive policies: `USING (false)` for INSERT/UPDATE/DELETE
   - Only SELECT allowed on public data (vendors, menu_items, availability)

5. **Supabase Free Tier Has NO Backups** 🔴 CRITICAL:
   - ACTION_PLAN.md incorrectly stated "Daily backups, 7 days"
   - Reality: Free Plan does NOT include project backups
   - Immediate action needed: Manual backups or Neon.tech migration

6. **Excessive Notification Polling**:
   - Frontend was polling `/notifications/unread-count` every 5 seconds
   - Even when SSE (Server-Sent Events) was connected!
   - SSE is already implemented but polling was "safety net"
   - Fix: Disabled polling when SSE is connected (~80% API call reduction)

7. **Slow Queries Are Supabase Dashboard Queries**:
   - The 47% / 33% time-consuming queries are Supabase's own dashboard queries
   - Actual application queries (vendor search, user lookup) are fast (<1ms)
   - No performance issue with our application code

8. **Missing Cascade Delete Rules**:
   - Foreign keys don't specify `ON DELETE` behavior
   - Risk: Orphaned records or failed deletes
   - Need to add cascade rules in Phase 1.6

**Files Created**:

- `backend/db/migrations/raw/001_critical_fcm_token_fix.sql`
- `backend/db/migrations/raw/002_enable_rls_policies.sql`
- `backend/db/migrations/raw/003_index_optimization.sql`
- `backend/db/migrations/raw/004_rls_policies_only.sql`
- `backend/db/migrations/raw/005_users_table_fix.sql`
- `backend/db/migrations/raw/006_restrictive_rls_policies.sql`

**Files Modified**:

- `frontend/contexts/NotificationContext.tsx` - Disabled polling when SSE connected

**Key Decisions Made**:

1. **Error Tracking**: Use Sentry (not DataDog)
   - Sentry: 5K errors free, native FastAPI support, already in ACTION_PLAN.md
   - DataDog: No free tier, $15+/host/month, overkill for MVP

2. **Backups**: GitHub Actions automated weekly backups (REVISED)
   - Supabase Free has NO backups (critical finding)
   - Instead of migrating to Neon.tech (adds latency risk, migration complexity)
   - Created `.github/workflows/db-backup.yml` for automated weekly backups
   - Backups stored as GitHub artifacts for 30 days
   - Upgrade to Supabase Pro ($25/mo) when revenue justifies

3. **Redis Caching**: Already implemented for pub/sub
   - Need to extend for general caching and rate limiting
   - Code in `backend/src/modules/realtime/services/redis_pubsub.py`

4. **Cascade Deletes**: Add to Phase 1.6
   - All FKs need `ON DELETE CASCADE/SET NULL/RESTRICT` rules

5. **Infrastructure**: Stay on current stack (FINALIZED)
   - No Neon.tech migration needed
   - No Azure migration needed at this time
   - Supabase + Render (current) is sufficient for MVP

**Files Created This Session**:

- `backend/db/migrations/raw/001_critical_fcm_token_fix.sql`
- `backend/db/migrations/raw/002_enable_rls_policies.sql`
- `backend/db/migrations/raw/003_index_optimization.sql`
- `backend/db/migrations/raw/004_rls_policies_only.sql`
- `backend/db/migrations/raw/005_users_table_fix.sql`
- `backend/db/migrations/raw/006_restrictive_rls_policies.sql`
- `.github/workflows/db-backup.yml` - Automated backup workflow

**Files Modified This Session**:

- `frontend/contexts/NotificationContext.tsx` - Disabled polling when SSE connected
- `ACTION_PLAN.md` - Major update with Alembic, secrets, corrected backup info, checklist
- `PROGRESS.md` - This file

**Production Status**:

- [x] FCM token column added ✅
- [x] RLS enabled on 10/11 tables ✅
- [x] Restrictive policies on all 10 tables ✅
- [x] Polling optimization merged ✅
- [x] Automated backup workflow created ✅
- [x] Users table RLS ✅ (already enabled in Supabase)
- [x] Users table policy ✅ Session 5 (restrictive policy added 2026-01-23 21:15 IST)
- [ ] Set up GitHub Secrets for backup workflow

**Next Steps**:

1. Set up GitHub Secrets (`SUPABASE_DB_HOST`, `SUPABASE_DB_PASSWORD`)
2. Test backup workflow manually via `workflow_dispatch`
3. Deploy frontend changes (polling optimization)
4. Try users table RLS at 3-4 AM IST
5. Implement Sentry error tracking
6. Add cascade delete rules

---

### Session 4: 2026-01-23 (Performance Optimization Sprint)

**Duration**: ~45 minutes  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- Continuing Phase 1 Immediate Wins from ACTION_PLAN.md
- Focus on performance improvements before deployment

**Work Completed**:

1. **Removed `next-pwa` Dead Dependency**:
   - Confirmed package was installed but unused (manual PWA implementation exists)
   - Ran `npm uninstall next-pwa` - removed 262 packages!
   - Ran `npm audit fix` - fixed 1 moderate vulnerability

2. **Reduced Token Timeout (5s → 2s)**:
   - Modified `frontend/src/lib/api/client.ts`
   - Tokens should be cached and return instantly
   - 2 seconds still generous for edge cases

3. **Created Timing Middleware**:
   - New file: `backend/src/core/middleware.py`
   - `TimingMiddleware`: Adds `X-Request-ID` and `X-Response-Time` headers
   - Logs all requests with timing (except health checks)

4. **Created Security Headers Middleware**:
   - `SecurityHeadersMiddleware` in same file
   - Adds: X-Content-Type-Options, X-Frame-Options, X-XSS-Protection
   - Production-only: HSTS, CSP, Permissions-Policy

5. **Integrated Sentry Error Tracking**:
   - Added `sentry-sdk[fastapi]>=2.0.0` to requirements.txt
   - Integrated in `server.py` (production-only)
   - 10% performance trace sampling

6. **Created In-Memory Caching System**:
   - New file: `backend/src/core/cache.py`
   - `InMemoryCache` class with TTL support
   - Pre-configured caches: `vendor_cache`, `menu_cache`, `api_cache`
   - Suitable for single-instance MVP deployment

7. **Added Vendor Discovery Caching**:
   - Modified `backend/src/modules/customer/api/vendors.py`
   - 5-minute TTL for vendor list (vendors rarely change)
   - Added `X-Cache: HIT/MISS` header for debugging
   - Added `Cache-Control: s-maxage=300, stale-while-revalidate=600` for edge caching

**Key Discovery: lucide-react Cannot Be Removed Yet**:

- Searched codebase: found 48 files importing from lucide-react
- Would require significant migration effort to @tabler/icons-react
- Deferred to future session

**Files Created**:

- `backend/src/core/middleware.py` - Timing + Security headers middleware
- `backend/src/core/cache.py` - In-memory caching with TTL
- `backend/db/migrations/raw/007_cascade_delete_rules.sql` - Database hardening migration

**Files Modified**:

- `frontend/package.json` - Removed next-pwa
- `frontend/src/lib/api/client.ts` - Reduced token timeout
- `backend/requirements.txt` - Added sentry-sdk
- `backend/src/core/server.py` - Registered middlewares, added Sentry init, added API versioning
- `backend/src/modules/customer/api/vendors.py` - Added caching
- `PROGRESS.md` - This file

**Additional Work Completed** (Part 2 of Session 4):

1. **Database Hardening Migration Created**:
   - File: `backend/db/migrations/raw/007_cascade_delete_rules.sql`
   - Adds ON DELETE CASCADE/SET NULL/RESTRICT to all 16 foreign keys
   - Prevents orphaned records when users/vendors are deleted
   - **Must run in Supabase SQL Editor before going live**

2. **API Versioning Implemented**:
   - All routes now available under `/api/v1/*` prefix
   - Legacy routes (`/customer/*`, `/vendor/*`, etc.) kept for backward compatibility
   - Mobile app should ALWAYS use `/api/v1/*` endpoints
   - Example: `/api/v1/customer/vendors` and `/customer/vendors` both work

**Environment Variables to Add (Production)**:

| Variable | Purpose |
| --- | --- |
| `SENTRY_DSN` | Sentry error tracking DSN |

**Next Steps**:

1. ✅ Backend tested locally - all changes working
2. Run migration 007 in Supabase SQL Editor (cascade deletes)
3. Deploy to Render (backend) and Vercel (frontend)
4. Measure improvement in Vercel Speed Insights
5. Set up GitHub Secrets for backup workflow
6. Try users table RLS at 3-4 AM IST

---

### Session 5: 2026-01-23 (Database Security & UX Polish)

**Duration**: ~15 minutes  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- User confirmed RLS was already enabled on `users` table in Supabase
- User needed a restrictive policy for the `users` table
- User noticed an ugly black loading screen before the app loads

**Work Completed**:

1. **Users Table RLS Policy**:
   - Created restrictive RLS policy for `users` table (executed in Supabase SQL Editor)
   - All operations (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) use `USING(false)`
   - Follows same pattern as other sensitive tables

2. **Optimistic UI Implementation**:
   - **Vendor OrderList**: `handleStatusUpdate`, `handleBulkAccept`, `handleBulkDeliver`
   - **Customer Orders**: `handleCancel`
   - Pattern: Update UI immediately → Make API call → Revert on failure
   - Makes order actions feel instant (no waiting for network round-trip)

3. **Loading Screen Polish**:
   - Replaced ugly `<div>Loading...</div>` in `Providers.tsx`
   - New design: Dark theme, centered spinner, app branding, subtle gradient
   - Loading state now feels intentional and premium

**Files Modified**:

- `frontend/components/Providers.tsx` - Premium loading screen
- `frontend/app/vendor/components/OrderList.tsx` - Optimistic UI for vendor order actions
- `frontend/app/customer/orders/page.tsx` - Optimistic UI for customer order cancellation
- `PROGRESS.md` - This file

**TypeScript Validation**: ✅ Passed (`npx tsc --noEmit`)

**Production Status**:

- [x] Users table RLS policy added ✅
- [x] Optimistic UI for vendor order actions ✅
- [x] Optimistic UI for customer order cancellation ✅
- [x] Polished loading screen ✅
- [ ] Test and deploy changes

**Next Steps**:

1. Test frontend locally to verify loading screen and optimistic UI
2. Deploy to Vercel (frontend) and Render (backend)
3. Measure improvement in Vercel Speed Insights
4. Run migration 007 for cascade delete rules

---

## Key Learnings

### Technical Learnings

1. **NullPool with PgBouncer**: Using `NullPool` in SQLAlchemy when connecting through PgBouncer means new TCP connections for every request. This is correct for serverless but adds latency for persistent servers.

2. **SQL Echo Logging**: `echo=True` in SQLAlchemy logs every SQL statement to stdout. This is an I/O operation that can add 50-100ms to request times.

3. **Azure Pricing Model**: App Service B1 is a fixed monthly cost ($13/mo), NOT usage-based. The free tier (F1) has cold starts just like Render free.

4. **Render Starter vs Azure B1**: Render Starter ($7/mo) is cheaper than Azure B1 ($13/mo) and both are always-on. Azure credits can't be used on Render.

5. **PWA Implementation**: The project uses manual service worker registration, not next-pwa. The package is dead code.

6. **SQLAlchemy query_cache_size vs asyncpg statement_cache_size** 🔴 CRITICAL (Session 2):
   - `statement_cache_size=0` in asyncpg only disables asyncpg's prepared statement cache
   - SQLAlchemy has its OWN query cache (`query_cache_size`) that caches compiled queries
   - When PgBouncer rotates connections, SQLAlchemy's cached queries reference stale prepared statements
   - **BOTH must be set to 0** for PgBouncer transaction mode compatibility:

     ```python
     connect_args = {"statement_cache_size": 0}  # asyncpg level
     engine_kwargs = {"query_cache_size": 0}     # SQLAlchemy level
     ```

7. **HTTP Status Codes for Auth Errors** (Session 2):
   - TimeoutError during auth → 503 Service Unavailable (temporary, retry-able)
   - Invalid token → 401 Unauthorized (permanent, need re-login)
   - Mixing these up causes frontend confusion about whether to retry or re-authenticate

### Architectural Learnings

1. **"Physics of Latency"**: Backend and database MUST be co-located. The user already moved Supabase to Singapore (same as Render) - this was the right call.

2. **Fail-Open vs Fail-Closed**: For rate limiting, fail-open is better. If Redis is down, serve users rather than blocking everyone.

3. **API Versioning**: Critical before mobile app launch. Mobile updates are not instant like web deploys. Breaking changes will crash old app versions.

4. **Optimistic UI**: Update UI immediately on user action, revert on failure. This masks network latency entirely.

5. **Edge Caching**: Use `Cache-Control: s-maxage=300, stale-while-revalidate=600` for CDN caching with background refresh.

### Process Learnings

1. Always check `package.json` for unused dependencies before assuming they're needed.

2. Read the `next.config.ts` to understand what's actually being used vs what's installed.

3. Environment detection (`IS_PRODUCTION`) affects many code paths - trace both branches.

4. Database configuration is often the root cause of slow APIs, not the application code itself.

---

## Context for Future Sessions

### If Performance is Still Bad After Phase 1

Check these in order:

1. Is Render still on free tier? (cold starts)
2. Is `echo` still True in database.py?
3. Is the vendor cache actually working? (check logs)
4. Are security headers adding latency? (shouldn't, but check)

### If Database Errors Occur

1. Check if using PgBouncer (Supabase) or direct connection (Neon/Azure)
2. PgBouncer requires `statement_cache_size=0` and `NullPool`
3. Direct connections can use regular pooling

### If Mobile App Integration Issues

1. Check API versioning is implemented (`/api/v1/`)
2. Check CORS allows mobile origins
3. Check push notification tokens are being stored correctly

### Important File Locations

```text
Backend entry point:      backend/app/main.py (re-exports from src/core/server)
Backend server:           backend/src/core/server.py
Database config:          backend/src/core/database.py
Vendor discovery API:     backend/src/modules/customer/api/vendors.py
Frontend API client:      frontend/src/lib/api/client.ts
Frontend package.json:    frontend/package.json
Next.js config:           frontend/next.config.ts
```

### Commands to Remember

```bash
# Backend
cd backend
source venv/bin/activate
python -m uvicorn src.core.server:app --reload --host 0.0.0.0 --port 8000

# Frontend
cd frontend
npm run dev

# Remove dead dependencies
npm uninstall next-pwa lucide-react

# Run tests with coverage
pytest --cov=src --cov-report=html tests/
```

---

## Metrics to Track

| Metric | Baseline (2026-01-18) | Target | Current |
| --- | --- | --- | --- |
| Vercel RES Score | 62 | 90+ | - |
| TTFB | 2.55s | <200ms | - |
| FCP | 2.85s | <1.0s | - |
| LCP | 3.93s | <2.0s | - |
| CLS | 0.31 | <0.1 | - |
| Vendor Search API | 5+ seconds | <500ms | - |

---

## Questions to Resolve

1. **Hosting Decision**: Render Starter ($7/mo) vs Azure B1 ($13/mo)?
   - Render: Simpler, cheaper, already configured
   - Azure: Student credits, ecosystem integration

2. **Database Decision**: Stay on Supabase vs migrate to Neon/Azure?
   - Supabase: Already set up, has PgBouncer
   - Neon: Native pooling, point-in-time recovery
   - Azure: Same ecosystem if using Azure hosting

3. **When to implement API versioning?**
   - Before any mobile app API calls
   - Should be done in Phase 1.5

---

## Notes for Agent

1. **Always read this file first** when starting a new session about TheLSC performance/migration.

2. **Update this file** at the end of each session with:
   - Work completed
   - Decisions made
   - Key discoveries
   - Next steps

3. **Check ACTION_PLAN.md** for detailed implementation instructions.

4. **Check systems-engineering.md** for architectural principles and S-tier patterns.

5. The user prefers:
   - Extremely detailed explanations
   - Tables for comparisons
   - Code examples for implementations
   - Cost breakdowns with multiple options

---

### Session 6: 2026-01-25 (Azure Migration & Infrastructure Setup)

**Duration**: ~6 hours  
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- Decision to migrate backend to Azure App Service (using student credits)
- Vercel frontend remains on Vercel
- Supabase DB abandoned due to latency concerns

**Work Completed**:

1. **Azure App Service Deployment**:
   - Created App Service Plan (Linux)
   - Configured Startup Command: `uvicorn src.core.server:app --host 0.0.0.0 --port 8000`
   - Set Build Flag: `SCM_DO_BUILD_DURING_DEPLOYMENT=true` (Critical for installing dependencies)
   - deployed via `az webapp deployment source config-zip`

2. **Database Migration to Azure PostgreSQL**:
   - Migrated from Supabase (Singapore) to Azure Postgres (Central India)
   - Restored schema and data using `pg_dump` | `psql` pipe
   - Fixed `sslmode` incompatibility (SQLAlchemy vs Azure)
   - Fixed missing `fcm_token` column (schema mismatch)
   - Fixed missing `device_type` and `user_agent` columns in `push_subscriptions`
   - Fixed Vendor Search logic (adapted to work with Postgres ARRAYs)

3. **Critical Code Fixes**:
   - `models.py`: Added correct logic to detect `postgres://` URLs (was defaulting to SQLite)
   - `database.py`: Optimized for Azure (SSL=require, stripped `sslmode` parameter)
   - `vendors.py`: Rewrote caching and search logic for reliability

4. **Frontend Integration**:
   - Updated Vercel Environment Variable `NEXT_PUBLIC_API_URL`
   - Redeployed Frontend

**Current Status**:

- **Backend**: LIVE on Azure (Central India) 🟢
- **Frontend**: LIVE on Vercel (connected to Azure Backend) 🟢
- **Database**: LIVE on Azure Postgres (Central India) 🟢
- **Performance**: Vendor Search < 200ms (Cached)

**Key Learnings**:

- **Azure Connection Strings**: Azure provides `?sslmode=require` which breaks `asyncpg`. Must strip it and pass `ssl="require"` in `connect_args`.
- **Latency**: Co-locating App Service and DB in "Central India" eliminated the 1s+ latency from Supabase Singapore.
- **Zip Deploy**: Faster and more reliable than configuring complex CI/CD for initial MVP setup.

**Next Steps**:

- Set up GitHub Actions for CI/CD (replace manual Zip deploy)
- Configure Clerk Webhooks
- Monitoring & Alerts setup

---

#### Session 6 Metrics to Track

| Metric | Baseline (2026-01-18) | Target | Current (2026-01-25) |
| --- | --- | --- | --- |
| Vercel RES Score | 62 | 90+ | **TBD** |
| TTFB | 2.55s | <200ms | **<180ms** ✅ |
| Vendor Search API | 5+ seconds | <500ms | **180ms** ✅ |
| Hosting Cost | $0 | Optimized | **$0 (Credits)** |

---

#### Session 6 Questions to Resolve

1. **CI/CD**: How to automate the Zip deploy? (Answer: GitHub Actions `azure/webapps-deploy` action)
2. **Monitoring**: Azure Application Insights vs Sentry? (Answer: Sentry already integrated, Application Insights valid for infra metrics)

---

#### Session 6 Notes for Agent

1. **Always read this file first** when starting a new session.
2. The infrastructure is now HYBRID: Vercel (Frontend) + Azure (Backend/DB).
3. Database is PostgreSQL (Azure Flex Server).
4. **Environment**: Production is fully set up.

### Session 7: 2026-01-25 (CI/CD Pipeline & Contributing Rules)

**Duration**: ~1.5 hours
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- Azure Migration complete.
- Need to replace manual zip deployment with automated CI/CD.
- Need to formalize contribution rules for team.

**Work Completed**:

1. **CI/CD Pipeline Created**:
    - Created `.github/workflows/deploy.yml`.
    - Configured to auto-deploy backend to Azure Web App on push to `main`.
    - Used `azure/webapps-deploy@v3` action.

2. **Contributing Guidelines**:
    - Created `CONTRIBUTING.md`.
    - Established strict "No Push to Main" rule.
    - Defined Branching Strategy: `main` <- `feature/xx`.

3. **Critical Fixes**:
    - Fixed `vendors.py` to use Postgres-native ARRAY queries (replacing SQLite logic).
    - Fixed `database.py` to handle Azure SSL requirements correctly.
    - Deleted sensitive `thelsc_backup.sql` from git tracking (security).

**Key Learnings**:

- **Azure Basic Auth**: Azure now disables Basic Auth by default for SCM/Publishing. Must be manually enabled in "Configuration > General Settings" to download the Publish Profile.
- **Secrets Management**: Contributors cannot add Repo Secrets. Only the Repo Owner (Admin) can.

**Current Status**:

- **CI/CD**: Active. Waiting for Repo Owner to add `AZURE_PUBLISH_PROFILE` secret.
- **Codebase**: Cleaned, documented, and ready for team scaling.

**Next Steps**:

1. **Repo Owner Action**: Add `AZURE_PUBLISH_PROFILE` secret to GitHub.
2. **Verify**: Re-run the failed GitHub Action job.
3. **Expansion**: Start "Phase 3: Optimization" (Redis caching, Monitoring).

---

*Last session ended: 2026-01-26 23:45 IST*
*Next expected session: Phase 3 (Monitoring & Alerts)*

---

### Session 8: 2026-01-26 (Redis Caching & Optimization)

**Duration**: ~1 hour
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- Successfully migrated to Azure (Phase 2 complete).
- CI/CD pipeline set up (waiting for secret).
- Goal: Implement Phase 3 optimizations (Redis Caching, Rate Limiting, Connection Pooling).

**Work Completed**:

1. **Redis Caching Implementation**:
   - Created `backend/src/shared/utils/redis_cache.py`:
     - robust `cache_get`, `cache_set`, `cache_delete` methods
     - Handles Redis connection errors gracefully (non-blocking)
     - Uses `redis-py` async client

2. **Rate Limiting Implementation**:
   - Created `backend/src/shared/utils/rate_limiter.py`:
     - Sliding window algorithm using Redis
     - Tiers: Anonymous (30/min), Authenticated (100/min), Premium (500/min)
     - Fails open (allows request) if Redis is down
     - Added `rate_limit_dependency` for easy route integration

3. **Vendor API Optimization**:
   - Modified `backend/src/modules/customer/api/vendors.py`:
     - Replaced in-memory cache with Redis cache (5-min TTL)
     - Added Rate Limiting to `GET /vendors` endpoint
     - Added explicit `Cache-Control` headers for CDN (s-maxage=300)

4. **Database Connection Pooling**:
   - Modified `backend/src/core/database.py`:
     - Added detection for `IS_USING_PGBOUNCER` env var
     - **Default (Azure Native)**: Uses `QueuePool` (pool_size=5, max_overflow=10) for better performance
     - **Legacy (PgBouncer)**: Keeps `NullPool` if explicitly enabled
     - This solves the "new connection per request" latency issue on Azure

**Files Created**:

- `backend/src/shared/utils/redis_cache.py`
- `backend/src/shared/utils/rate_limiter.py`

**Files Modified**:

- `backend/src/modules/customer/api/vendors.py`
- `backend/src/core/database.py`

**Key Decisions**:

- **Fail-Open Strategy**: If Redis is down, Rate Limiter allows traffic and Cache returns basic DB results. This ensures reliability.
- **Pooling Strategy**: Switched to Application-side pooling (`QueuePool`) as default for Azure. This is standard for Azure Postgres Flexible Server (port 5432) and significantly reduces latency compared to `NullPool`.

**Next Steps**:

1. **Azure Configuration**:
   - Set `IS_USING_PGBOUNCER=false` (or leave unset) in Azure App Service.
   - Set `REDIS_URL` in Azure App Service (from Azure Cache for Redis).
2. **Verify Deployment**:
   - Deploy backend and check logs for "PostgreSQL configured with QueuePool".
   - Check headers for `X-Cache: HIT` on repeated vendor requests.

---

### Session 9: 2026-01-27 (Bug Fix & Score)

**Duration**: ~30 minutes
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- Redis/Pooling PR merged. Vercel Speed Score jumped to **88**!
- Bug Report: Creating order with >1 item fails with "Network Error".

**Work Completed**:

1. **Bug Investigation**:
    - Identified N+1 query loop in `place_order`.
    - Identified Critical Type Mismatch: `str(uuid)` vs `UUID` object.
    - PostgreSQL `UUIDType` requires strict UUID objects, whereas SQLite (dev) accepted strings.

2. **Fix Implemented** (`backend/src/modules/customer/api/orders.py`):
    - Replaced iterative validation loop with **Batch Query** (`MenuItem.id.in_(...)`).
    - Removed unsafe `str()` casting for `vendor_id` and `menu_item_id` to ensure PostgreSQL compatibility.
    - This fixes the 500 error for multi-item orders and improves performance.

**Current Status**:

- **Vercel RES**: 88/100 (Success!)
- **Backend**: Optimized `place_order` ready for deployment.

**Next Steps**:

- Deploy fix.
- Verify multi-item order placement.

### Session 10: 2026-01-27 (Frontend Optimization & Critical Database Fixes)

**Duration**: ~1.5 hours
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- **Critical Bug**: Multi-item orders failing with `500 Network Error` on production (PostgreSQL type mismatch).
- **Performance Issue**: Vendor search "feels slow" despite previous caching.
- **Frontend Optimization**: Decision to consolidate icon libraries to improve bundle size.

**Work Completed**:

1. **Frontend Bundle Optimization**:
    - **Action**: Migrated all 7 components using `@tabler/icons-react` to `lucide-react`.
    - **Cleanup**: Uninstalled `@tabler/icons-react` dependency completely.
    - **Impact**: Reduced JavaScript bundle size by removing a redundant icon library.

2. **Critical Backend Fix (Order Placement)**:
    - **File**: `backend/src/modules/customer/api/orders.py`
    - **Fix**: Implemented robust UUID handling that explicitly checks `is_postgres`.
        - SQLite: Converts UUIDs to strings (required for SQLite driver).
        - PostgreSQL: Keeps UUID objects (requried for asyncpg).
    - **Safety**: Added `try-except` block with detailed logging to catch future DB errors without crashing the app.

3. **Database Performance Fix (Vendor Search)**:
    - **Discovery**: Identified that `vendor_availability` table lacked an index on `(vendor_id, date)`.
    - **Impact**: Every vendor search was performing a *sequential scan* on availability records, causing latency.
    - Create migration `backend/db/migrations/raw/performance_fix_v2.sql`.
    - Apply index to Production DB manually.

4. **Verification**:
    - **Clerk Webhooks**: Configured in Clerk Dashboard (`/api/v1/webhooks`). (Verified by User)
    - **Observability**: Checkly checks passing (100% availability). (Verified by User)
    - **Database Migrations**: Decision to skip Alembic (Project is MVP, raw SQL files sufficient).

**current Status**:

- **Backend**: Optimization v2 merged to `main`.
- **Infrastructure**: Webhooks and Monitoring active.
- **Documentation**: Reorganized (Architecture docs moved to `devdocs/`).

**Next Steps**:

- **Maintenance**: Regular dependency updates.
- **Feature Dev**: Mobile App API development (Phase 4).

---

### Session 11: 2026-01-28 (Wrap-up & Infra Verification)

**Duration**: ~15 minutes
**Participants**: Aniruddha + Claude (Antigravity)

**Context Given**:

- User confirmed "Optimization v2" merge.
- User confirmed Clerk Webhooks are configured in dashboard.
- User confirmed Checkly is live and passing.
- Decision: Skip Alembic setup (overkill for current stage).

**Work Completed**:

1. **Documentation Cleanup**:
    - Moved `ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`, etc., to `devdocs/` directory to declutter root.
    - Updated `PROGRESS.md` to reflect accurate state.

2. **Infrastructure Verification**:
    - **Clerk Webhooks**: Endpoint `https://.../api/v1/webhooks` configured for `user.created`, `user.updated`, `user.deleted`.
    - **Checkly**: All checks passing (Singapore/Mumbai regions).

3. **Phase 3 Completion**:
    - Optimization: **DONE** (Redis, Pooling, Indexes).
    - Monitoring: **DONE** (Checkly, Sentry).
    - Reliability: **DONE** (Webhooks configured, Type safety fixes).

**Project Status**: **PHASE 3 COMPLETE** ✅

**Next Phase**: **Phase 4: Mobile Preparation / Maintenance**

---
