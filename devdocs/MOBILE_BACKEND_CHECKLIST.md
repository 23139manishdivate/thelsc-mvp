# TheLSC Mobile Backend Readiness Checklist

## Backend Changes Required Before Mobile App Launch

> **Purpose**: Tracks every backend modification needed to fully support the mobile app. These items were identified during exhaustive code analysis and are all verified against actual source code.
>
> **Last Updated**: February 22, 2026

---

## 🔴 CRITICAL — Must Do Before Launch

### 1. Expo Push Notification Support

**Status**: NOT IMPLEMENTED
**File**: `backend/src/modules/notifications/services/notification_service.py` → `_send_single_push()`

**Current Behavior**: The `_send_single_push()` method only supports Web Push (VAPID) subscriptions. It constructs a `webpush()` payload and sends via `pywebpush`.

**Required Change**: Detect Expo push tokens (stored as `endpoint = "expo:<token>"` in `PushSubscription`) and route them through Expo's HTTP/2 push API instead of `pywebpush`.

```python
# In _send_single_push(), add before the webpush() call:
if subscription.endpoint.startswith("expo:"):
    expo_token = subscription.endpoint[5:]  # Remove "expo:" prefix
    await self._send_expo_push(expo_token, data)
    return
```

**New method needed**:

```python
async def _send_expo_push(self, expo_token: str, data: dict):
    """Send notification via Expo's push API."""
    import httpx
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://exp.host/--/api/v2/push/send",
            json={
                "to": expo_token,
                "title": data.get("title", "TheLSC"),
                "body": data.get("body", ""),
                "data": data.get("data", {}),
                "sound": "default",
                "priority": "high",
            },
        )
        if response.status_code != 200:
            logger.error(f"Expo push failed: {response.text}")
```

**Dependencies**: `httpx` (already installed).

---

### 2. CORS Configuration for Mobile

**Status**: NEEDS UPDATE
**File**: `backend/src/core/server.py` line 91

**Current**: `ALLOWED_ORIGINS` does not include mobile deep link schemes.

**Required**: Add to `ALLOWED_ORIGINS` environment variable:

```
exp://localhost:8081,exp://192.168.x.x:8081
```

**Note**: In development mode (`IS_PRODUCTION = False`), CORS is already set to `["*"]`, so this only matters for production. However, Expo's request origin may be different from web — test and verify.

---

### 3. Clerk Authorized Parties for Mobile

**Status**: NEEDS UPDATE
**File**: `backend/src/modules/users/clerk_auth.py` line 34-37

**Current**:

```python
CLERK_AUTHORIZED_PARTIES = os.getenv(
    "CLERK_AUTHORIZED_PARTIES",
    "http://localhost:3000,...,https://thelsc-mvp.vercel.app"
)
```

**Required**: Add the mobile app's Clerk `azp` claim to `CLERK_AUTHORIZED_PARTIES` env var. The mobile Expo app will have a different `azp` value. Check what `@clerk/clerk-expo` sends as `azp` and add it.

**Risk**: Without this, all mobile API calls will fail with `401 Invalid token: unauthorized origin`.

---

### 4. Notification Mark-as-Read Behavior

**Status**: POTENTIALLY BREAKING FOR MOBILE UX
**File**: `backend/src/modules/notifications/api/notification_router.py` lines 81-101, 104-116

**Current Behavior**:

- `PUT /notifications/{id}/read` — **DELETES** the notification (not marks as read)
- `PUT /mark-all-read` — **DELETES ALL** notifications

**Mobile Impact**: Mobile UX typically expects notifications to persist after being "read" (grayed out, moved to "read" section). The current backend behavior means once a user reads a notification, it's gone forever.

**Options**:

1. **Accept as-is**: Mobile treats "read" as "dismiss/delete"
2. **Backend fix**: Change to actually set `is_read = True` and `read_at = now()` instead of deleting
3. **New endpoints**: Add `DELETE /notifications/{id}` and update `PUT /read` to actually mark read

**Recommendation**: Option 2 — actual mark-as-read behavior. This is a 5-line change.

---

## 🟡 IMPORTANT — Should Do Before Launch

### 5. Pagination for Order Lists

**Status**: NOT IMPLEMENTED
**Files**: Both customer and vendor order GET endpoints

**Current**: Returns ALL orders without pagination. As users accumulate hundreds of orders, this becomes a performance issue for mobile (bandwidth, rendering, memory).

**Required**: Add `offset`, `limit`, and `cursor` query parameters to:

- `GET /customer/orders`
- `GET /vendor/orders`

---

### 6. Device Type Tracking Enhancement

**Status**: PARTIAL
**File**: `backend/src/shared/models.py` → `PushSubscription` model

**Current**: `device_type` field exists (String(20)) but is optional. Mobile should always send `"ios"` or `"android"`.

**Recommendation**: Enforce `device_type` for mobile subscriptions to enable platform-specific notification tuning (e.g., Android notification channels, iOS badge behavior).

---

### 7. Vendor Profile Activation Side Effect

**Status**: DOCUMENTED FOR AWARENESS
**File**: `backend/src/modules/vendor/api/profile.py` line 30

**Behavior**: `POST /vendor/profile` automatically sets `is_active = True` on ANY profile update. This means a vendor who updates their profile will become visible to customers even if they didn't intend to go live.

**Mobile Impact**: If the mobile app has a "save profile" button, pressing it will make the vendor live. Ensure the UI makes this clear.

---

### 8. Rate Limiting Not Active on API

**Status**: DEFINED BUT NOT APPLIED
**File**: `backend/src/shared/utils/rate_limiter.py`

**Current**: `rate_limit_dependency` exists as a FastAPI dependency but is NOT applied to any routes. It requires Redis to function.

**Impact**: Without rate limiting, the mobile app could potentially overwhelm the backend with rapid polling or retry loops.

**Recommendation**: Apply rate limiting to at least:

- `POST /customer/order` (prevent duplicate orders)
- `POST /push/subscribe` (prevent registration storms)

---

## 🟢 NICE TO HAVE — Post-Launch

### 9. Caching Headers for Mobile

**Status**: NOT IMPLEMENTED

**Current**: `SecurityHeadersMiddleware` sets `Cache-Control: no-store` for all API routes. This prevents mobile HTTP caching.

**Recommendation**: Allow caching for read-only endpoints:

- `GET /customer/vendors` — `Cache-Control: max-age=300` (5 min)
- `GET /customer/menu/{vendor_id}` — `Cache-Control: max-age=120` (2 min)
- `GET /vendor/stats` — `Cache-Control: max-age=60` (1 min)

---

### 10. Separate BillingResponse Schema

**Status**: INCONSISTENCY
**Files**: `vendor/api/customers.py` uses `BillingResponse` (total_revenue + order_count), `customer/api/billing.py` uses `CustomerBillingResponse` (total_due + order_count + vendor_groups).

**Mobile Impact**: The API Reference documents these correctly, but be aware that `vendorApi.getBilling()` returns a different shape than `customerApi.getBilling()`. The TypeScript types must differ accordingly.

---

### 11. AppState-Based Refresh Strategy

**Status**: MOBILE-SPECIFIC — NO BACKEND CHANGE

**The web frontend uses SSE (Server-Sent Events) for real-time updates, which is NOT suitable for mobile background.**

**Mobile Strategy**:

- Use `AppState` listener to refetch data when app comes to foreground
- Use push notifications for critical updates (order status changes)
- Poll vendor orders every 30s (already in guide)
- Poll unread notification count every 30s (already in guide)

---

## Summary Matrix

| # | Item | Severity | Effort | Status |
|---|------|----------|--------|--------|
| 1 | Expo Push Support | 🔴 Critical | Medium | Not implemented |
| 2 | CORS for Mobile | 🔴 Critical | Small | Needs env update |
| 3 | Clerk Authorized Parties | 🔴 Critical | Small | Needs env update |
| 4 | Mark-as-Read Behavior | 🔴 Critical | Small | Design decision needed |
| 5 | Order Pagination | 🟡 Important | Medium | Not implemented |
| 6 | Device Type Enforcement | 🟡 Important | Small | Partial |
| 7 | Profile Activation Side Effect | 🟡 Important | None | Documented |
| 8 | Rate Limiting Activation | 🟡 Important | Medium | Not applied |
| 9 | Caching Headers | 🟢 Nice-to-have | Small | Not implemented |
| 10 | Billing Schema Consistency | 🟢 Nice-to-have | Small | Documented |
| 11 | AppState Refresh | 🟢 Nice-to-have | None | Mobile-only |

---

*This checklist must be reviewed and all 🔴 CRITICAL items resolved before submitting the mobile app for testing.*
