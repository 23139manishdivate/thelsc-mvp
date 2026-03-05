# TheLSC Mobile — Pre-Launch Checklist & Guides

> **Created:** 2026-02-24
> **Purpose:** Step-by-step guides for every remaining manual task before the app is production-ready.

---

## Table of Contents

1. [Task 1: Create Development Build (Push Notification Testing)](#task-1-create-development-build)
2. [Task 2: Backend — Expo Push Token Support](#task-2-backend-expo-push-token-support)
3. [Task 3: Backend — Fix Notification Mark-Read Bug](#task-3-backend-fix-notification-mark-read-bug)
4. [Task 4: E2E Functional Testing Checklist](#task-4-e2e-functional-testing-checklist)

---

## Task 1: Create Development Build

### Why This Is Needed

Expo Go (the app you're currently testing with) does **NOT** support push notifications on Android (SDK 53+). A "development build" is a custom native app compiled specifically for your project. It works like Expo Go (hot reload, dev tools) but with full native module support including push notifications.

### Prerequisites

| Requirement | How to Check | How to Install |
|-------------|-------------|----------------|
| Node.js 18+ | `node --version` | [nodejs.org](https://nodejs.org) |
| EAS CLI | `npx -y eas-cli --version` | Already installed via `npx -y` |
| Expo account | — | Create at [expo.dev](https://expo.dev) |
| Physical Android device | Connected via USB OR on same Wi-Fi | — |
| USB debugging enabled (Android) | Settings → Developer Options → USB Debugging | [Guide](https://developer.android.com/studio/debug/dev-options) |

### Step-by-Step

#### Step 1: Log into EAS

```bash
cd /Users/aniruddhabhavsar/Downloads/Engineering/Projects/TheLSC-Mobile

npx -y eas-cli login
```

- Enter your Expo account email and password.
- If you don't have an account, go to [expo.dev/signup](https://expo.dev/signup) and create one first.
- Verify login with: `npx -y eas-cli whoami`

#### Step 2: Link Your Project to EAS

```bash
npx -y eas-cli init
```

- This will create a project on Expo's servers and give you a **project ID**.
- It will automatically update `app.json` → `expo.extra.eas.projectId` with the real ID (replacing the placeholder `"your-eas-project-id"`).
- **Verify:** Open `app.json` and confirm `projectId` is no longer a placeholder.

#### Step 3: Build for Android (Development)

**Option A — Cloud build via EAS (recommended, no Android Studio needed):**

```bash
npx -y eas-cli build --profile development --platform android
```

- First time: EAS will ask to generate a new Android Keystore. **Say yes.**
- Build takes ~10-15 minutes on EAS servers.
- When done, EAS gives you a download link for the `.apk` file.
- Download the APK to your phone and install it.
  - You may need to allow "Install from unknown sources" in your phone settings.
  - On Samsung: Settings → Biometrics and Security → Install Unknown Apps
  - On other devices: Settings → Security → Unknown Sources

**Option B — Local build (requires Android Studio installed):**

```bash
npx expo run:android
```

- This compiles locally and installs directly on your USB-connected device.
- Requires Android Studio + Android SDK installed.
- Downloads ~2GB of Gradle dependencies on first run.

#### Step 4: Build for iOS (Development) — Optional

> **Requires:** MacOS, Xcode 15+, Apple Developer Account ($99/year)

```bash
# Local build (recommended for dev)
npx expo run:ios

# OR cloud build via EAS
npx -y eas-cli build --profile development --platform ios
```

- For EAS: First time will ask to create signing certificates. Follow the prompts.
- For local: Opens Xcode, compiles, and installs on your device/simulator.

#### Step 5: Connect the Development Build to Metro

After installing the development build on your device:

1. Make sure your phone and Mac/PC are on the **same Wi-Fi network**.
2. Start the Metro bundler:

   ```bash
   cd /Users/aniruddhabhavsar/Downloads/Engineering/Projects/TheLSC-Mobile
   npx expo start --dev-client
   ```

3. Open the development build app on your phone.
4. It will show your Metro bundler URL. Tap to connect.
5. The app should load with hot reload — identical to how Expo Go works, but now with push notification support.

#### Step 6: Verify Push Notifications Work

1. Open the app and sign in.
2. The app will request notification permission — **tap Allow**.
3. Check the Metro bundler console output. You should see:

   ```
   [Push] Expo push token: ExponentPushToken[xxxxxxxxxxxxxxx]
   [Push] Token registered with backend
   ```

4. If you see the token, push setup is working on the frontend side.
5. **Note:** Push notifications won't actually be DELIVERED until the backend supports Expo push tokens (see Task 2).

---

## Task 2: Backend — Expo Push Token Support ✅ DONE

### Why This Is Needed

The website uses **Web Push** (VAPID/p256dh/auth) for browser notifications. The mobile app uses **Expo Push** (different protocol entirely). The backend currently only supports Web Push. It needs to support BOTH simultaneously.

### What the Mobile App Already Does

The mobile app already sends push tokens to the backend in this format:

```typescript
// From lib/notifications.ts — subscribePushToken()
await pushApi.subscribe({
    endpoint: `expo:ExponentPushToken[xxxxx]`,
    keys: { p256dh: '', auth: '' },  // empty strings for Expo
    device_type: 'android' | 'ios',
});
```

The `expo:` prefix in the endpoint is the convention the mobile app uses to differentiate Expo tokens from web push subscriptions.

### Step-by-Step Changes on the Backend

> All changes are in the **thelsc-mvp** backend repository.

#### Step 1: Install the Expo Push SDK

```bash
cd /path/to/thelsc-mvp/backend

pip install exponent-server-sdk
```

Also add it to `requirements.txt`:

```
exponent-server-sdk>=2.1.0
```

#### Step 2: Create Expo Push Service

Create a new file `backend/services/expo_push.py`:

```python
"""
Expo Push Notification Service

Sends push notifications to mobile devices via Expo's push service.
Coexists alongside the existing Web Push service for the website.
"""

from exponent_server_sdk import (
    DeviceNotRegisteredError,
    PushClient,
    PushMessage,
    PushServerError,
)
import logging

logger = logging.getLogger(__name__)

# Create a single PushClient instance
push_client = PushClient()


def send_expo_push(token: str, title: str, body: str, data: dict = None):
    """
    Send a push notification to a single Expo push token.

    Args:
        token: ExponentPushToken[xxx] format
        title: Notification title
        body: Notification body
        data: Optional data payload (for tap-to-navigate)
              Expected: {"order_id": "uuid", "type": "order_status" | "new_order"}
    """
    try:
        response = push_client.publish(
            PushMessage(
                to=token,
                title=title,
                body=body,
                data=data or {},
                sound="default",
                channel_id="orders",  # Maps to Android notification channel
            )
        )
        # Validate response
        response.validate_response()
        logger.info(f"[Expo Push] Sent to {token[:30]}...")
    except DeviceNotRegisteredError:
        # Token is invalid — device uninstalled app or revoked permission
        logger.warning(f"[Expo Push] Device not registered: {token[:30]}...")
        # TODO: Remove this push subscription from the database
    except PushServerError as e:
        logger.error(f"[Expo Push] Server error: {e}")
    except Exception as e:
        logger.error(f"[Expo Push] Failed: {e}")


def send_expo_push_batch(tokens_and_messages: list[dict]):
    """
    Send push notifications in batch (up to 100 at once).

    Args:
        tokens_and_messages: List of dicts with keys: token, title, body, data
    """
    messages = []
    for item in tokens_and_messages:
        messages.append(
            PushMessage(
                to=item["token"],
                title=item["title"],
                body=item["body"],
                data=item.get("data", {}),
                sound="default",
                channel_id="orders",
            )
        )

    try:
        responses = push_client.publish_multiple(messages)
        for i, response in enumerate(responses):
            try:
                response.validate_response()
            except DeviceNotRegisteredError:
                logger.warning(
                    f"[Expo Push] Device not registered: {tokens_and_messages[i]['token'][:30]}..."
                )
    except PushServerError as e:
        logger.error(f"[Expo Push] Batch server error: {e}")
```

#### Step 3: Modify the Push Subscribe Endpoint

In `backend/routes/notifications.py` (or wherever `POST /push/subscribe` is handled):

Find the existing subscribe handler and add detection for Expo tokens:

```python
# In your existing push subscribe route handler:

@router.post("/push/subscribe")
async def subscribe_push(
    subscription: PushSubscription,
    current_user: User = Depends(get_current_user)
):
    endpoint = subscription.endpoint

    # Detect Expo push token
    if endpoint.startswith("expo:"):
        # Extract the actual Expo token
        expo_token = endpoint.replace("expo:", "")
        # Store with the expo: prefix intact so we know it's an Expo token later
        # ... save to database as-is ...

    # ... existing Web Push save logic ...
```

#### Step 4: Modify the Notification Sending Logic

In your notification sending function (wherever you trigger push notifications after creating a notification record):

```python
from backend.services.expo_push import send_expo_push

def send_push_to_user(user_id: str, title: str, body: str, data: dict = None):
    """Send push notification to all of a user's registered devices."""
    subscriptions = get_push_subscriptions(user_id)  # Your existing DB query

    for sub in subscriptions:
        if sub.endpoint.startswith("expo:"):
            # Mobile app — use Expo Push
            expo_token = sub.endpoint.replace("expo:", "")
            send_expo_push(expo_token, title, body, data)
        else:
            # Website — use existing Web Push (VAPID)
            send_web_push(sub, title, body, data)
```

#### Step 5: Test the Integration

1. Build the development build (Task 1).
2. Sign in on the mobile app → check console for `ExponentPushToken`.
3. Check your database: the token should be saved as `expo:ExponentPushToken[xxx]`.
4. Trigger a notification (e.g., place an order from the website).
5. The mobile app should receive the push notification.

### Data Payload Convention

The mobile app expects this structure in the `data` field:

```json
{
    "order_id": "uuid-of-order",
    "type": "new_order | order_status | cutoff_reminder"
}
```

- `order_id`: Used for tap-to-navigate to the order detail screen.
- `type`: Used for routing logic on the frontend.

---

## Task 3: Backend — Fix Notification Mark-Read Bug

### The Bug

When a user taps "mark as read" on a notification, the backend currently **deletes** the notification from the database instead of setting `is_read = true`. This means users lose their notification history.

### Where to Fix

In the backend, find these endpoints:

- `PUT /notifications/{id}/read`
- `PUT /notifications/mark-all-read`

### What to Change

#### Before (buggy)

```python
# PUT /notifications/{id}/read
async def mark_notification_read(notification_id: str, ...):
    await db.execute(
        "DELETE FROM notifications WHERE id = $1 AND user_id = $2",
        notification_id, user_id
    )

# PUT /notifications/mark-all-read
async def mark_all_read(...):
    await db.execute(
        "DELETE FROM notifications WHERE user_id = $1",
        user_id
    )
```

#### After (correct)

```python
# PUT /notifications/{id}/read
async def mark_notification_read(notification_id: str, ...):
    await db.execute(
        "UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2",
        notification_id, user_id
    )

# PUT /notifications/mark-all-read
async def mark_all_read(...):
    await db.execute(
        "UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false",
        user_id
    )
```

### Database Check

Verify the `notifications` table has an `is_read` column:

```sql
-- Run this in your Neon.tech SQL console:
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'notifications';
```

If `is_read` doesn't exist, add it:

```sql
ALTER TABLE notifications ADD COLUMN is_read BOOLEAN DEFAULT false;
```

### Also Verify: Unread Count Endpoint

The mobile app polls `GET /notifications/unread-count` every 30 seconds. Verify this endpoint exists and returns the correct count:

```python
# GET /notifications/unread-count
async def get_unread_count(...):
    count = await db.fetchval(
        "SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false",
        user_id
    )
    return {"count": count}
```

If this endpoint doesn't exist, create it. The mobile app expects exactly `{ "count": number }`.

---

## Task 4: E2E Functional Testing Checklist

This is the full checklist for testing the app end-to-end. You need **two devices** (or one device + the website on a laptop) to test the full flow.

### Setup

- **Device 1:** Phone with the mobile app (Expo Go is fine for now; use dev build if testing push)
- **Device 2:** Laptop with the website ([thelsc.in](https://thelsc.in))
- **You need at minimum 2 Clerk accounts:**
  - One **Customer** account
  - One **Vendor** account
- Both accounts should be in the same service area (same pincode)

### Pre-Test Checklist

Before starting tests, verify:

- [ ] The app opens without crashing
- [ ] The app shows the sign-in screen (not a blank/black screen)
- [ ] The backend is running: visit `https://thelsc-backend-api.azurewebsites.net/api/v1/health` in a browser — should return `{"status": "healthy"}`

---

### Test Group 1: Authentication

#### Test 1.1 — Customer Sign In

1. Open the mobile app.
2. Tap "Sign In" on the welcome screen.
3. Enter your **Customer** account credentials (email + password) OR use Google/social sign-in.
4. **Expected:** You land on the Customer Home screen with the pincode search bar.
5. **Verify:** Your name and email appear on the Profile tab.

#### Test 1.2 — Vendor Sign In

1. Sign out from the customer account (Profile tab → Sign Out).
2. Sign in with your **Vendor** account credentials.
3. **Expected:** You land on the Vendor Dashboard screen (showing today's orders).
4. **Verify:** Your business name appears in the header.

#### Test 1.3 — Sign Out

1. For customer: Go to Profile tab → tap "Sign Out" → confirm.
2. For vendor: Go to Settings → tap "Sign Out" → confirm.
3. **Expected:** Redirected to the welcome/sign-in screen.
4. **Verify:** Going back does NOT bring you to an authenticated screen.

#### Test 1.4 — Session Persistence

1. Sign in as Customer.
2. Fully close the app (swipe away from recent apps).
3. Re-open the app.
4. **Expected:** You're still signed in (not redirected to welcome screen).

---

### Test Group 2: Vendor Discovery

#### Test 2.1 — Search by Pincode

1. Sign in as Customer.
2. On the Home screen, type a pincode where your test vendor is registered.
3. Tap search / press Enter.
4. **Expected:** Your vendor appears in the list with business name, cutoff times, and availability status.

#### Test 2.2 — Vendor Details

1. Tap on a vendor from the list.
2. **Expected:** You see the vendor's menu items with names, prices, and availability.
3. **Verify:** Only items marked as "available" by the vendor should appear.

#### Test 2.3 — Empty Search

1. Type a pincode where no vendors exist (e.g., `999999`).
2. **Expected:** Shows an empty state message like "No vendors found in this area."

---

### Test Group 3: Cart & Checkout

#### Test 3.1 — Add Items to Cart

1. Open a vendor's menu.
2. Tap "+" on a menu item to add it to the cart.
3. Tap "+" again on the same item.
4. Tap "+" on a different item.
5. **Expected:** Cart shows:
   - First item: quantity 2
   - Second item: quantity 1
   - Total amount calculated correctly
6. **Verify:** Cart icon shows the total item count.

#### Test 3.2 — Remove Items from Cart

1. In the cart, tap "-" on an item with quantity 2.
2. **Expected:** Quantity decreases to 1, total recalculates.
3. Tap "-" again.
4. **Expected:** Item is removed from the cart.

#### Test 3.3 — Place an Order

1. Add items to the cart from a vendor with an active cutoff time.
2. Tap "Checkout" (or proceed to checkout).
3. On the checkout screen:
   - Select meal type (Lunch/Dinner) — pick whichever is currently available.
   - Enter a delivery address.
4. Tap "Place Order".
5. Confirm in the dialog.
6. **Expected:**
   - Success toast appears: "Order placed successfully! 🎉"
   - Redirected to the Orders screen.
   - Cart is cleared (should show 0 items).
   - Your new order appears in the orders list with status "Pending".

#### Test 3.4 — Cutoff Time Validation

1. Try to place an order for a meal type whose cutoff time has passed.
2. **Expected:** That meal type should be greyed out or show "Cutoff passed".
3. You should NOT be able to place an order for that meal type.

---

### Test Group 4: Order Management (Cross-Platform Sync)

#### Test 4.1 — Vendor Sees Customer's Order

1. Customer places an order on the mobile app.
2. Open the website and sign in as the Vendor.
3. Go to the vendor dashboard.
4. **Expected:** The customer's order appears with status "Pending".
5. **Verify:** Order details match (items, quantities, meal type, amount).

#### Test 4.2 — Vendor Accepts Order (Mobile)

1. Sign in as Vendor on the mobile app.
2. Find a pending order on the dashboard.
3. Tap "Accept" on the order.
4. **Expected:**
   - Status changes to "Accepted" immediately (optimistic update).
   - Success toast: "Order accepted".
   - Haptic feedback (vibration).

#### Test 4.3 — Status Sync to Customer

1. Vendor accepts order on mobile (Test 4.2).
2. On the Customer's mobile app, go to Orders tab.
3. Pull down to refresh.
4. **Expected:** Order status is now "Accepted".
5. **Also check on website:** Order status should be "Accepted" there too.

#### Test 4.4 — Vendor Delivers Order

1. As Vendor, find an accepted order.
2. Tap "Deliver".
3. **Expected:** Status changes to "Delivered".
4. **Verify on Customer app:** Order shows as "Delivered".
5. **Verify on website:** Same.

#### Test 4.5 — Customer Cancels Order

1. As Customer, find a pending order.
2. Tap "Cancel Order".
3. Confirm.
4. **Expected:**
   - Success toast: "Order cancelled".
   - Order status shows "Cancelled".
   - Haptic feedback.
5. **Verify on vendor dashboard (mobile or website):** Order shows "Cancelled".

#### Test 4.6 — Bulk Actions (Vendor)

1. As Vendor, ensure there are multiple pending orders.
2. Tap "Accept All" button on the dashboard.
3. **Expected:** All pending orders change to "Accepted" at once.
4. All orders show the updated status.

#### Test 4.7 — Order from Website → Mobile

1. As Customer, sign in on the **website** and place an order.
2. Open the Customer mobile app, go to the Orders tab.
3. Pull down to refresh.
4. **Expected:** The order placed on the website appears here too.

---

### Test Group 5: Billing

#### Test 5.1 — Billing Summary

1. Sign in as Customer on the mobile app.
2. Go to the Billing tab.
3. **Expected:** Shows billing grouped by vendor.
4. **Verify:** Total amount matches the sum of all your orders.

#### Test 5.2 — Billing Matches Website

1. Check billing on the mobile app.
2. Check billing on the website.
3. **Expected:** Amounts match exactly.

---

### Test Group 6: Vendor Kitchen (Menu Management)

#### Test 6.1 — View Menu Items

1. Sign in as Vendor on the mobile app.
2. Go to the Kitchen tab.
3. **Expected:** See your profile card (business name, address) and your menu items.

#### Test 6.2 — Add Menu Item

1. On the Kitchen screen, tap "Add Item".
2. Fill in:
   - Name: "Test Item"
   - Price: 100
   - Description: "A test item"
   - Toggle: Available ✅
3. Tap "Add Item" button.
4. **Expected:**
   - Success toast: "Menu item added".
   - New item appears in the menu list.
   - Modal closes.

#### Test 6.3 — Edit Menu Item

1. Tap on an existing menu item.
2. Change the price from ₹100 to ₹150.
3. Tap "Save Changes".
4. **Expected:**
   - Success toast: "Menu item updated".
   - Price updates in the list.
   - Modal closes.
5. **Verify on customer app:** Browse that vendor's menu → item shows ₹150.

#### Test 6.4 — Toggle Availability

1. Toggle the availability switch on a menu item (from Available to Unavailable).
2. **Expected:** Item becomes greyed out.
3. **Verify on customer app:** Item no longer appears in the vendor's menu (or shows as unavailable).

---

### Test Group 7: Profile Management

#### Test 7.1 — Customer Updates Address

1. Sign in as Customer.
2. Go to Profile tab.
3. Tap the edit icon on the Delivery Address card.
4. Enter a new address.
5. Tap "Save".
6. **Expected:**
   - Success toast: "Address updated".
   - New address appears on the profile.

#### Test 7.2 — Vendor Updates Profile

1. Sign in as Vendor.
2. Go to Settings.
3. Tap edit on the Business Profile card.
4. Change the business name.
5. Tap "Save".
6. **Expected:**
   - Success toast: "Profile updated".
   - Name updates on the settings screen.

---

### Test Group 8: Offline Behavior

#### Test 8.1 — Offline Banner

1. Open the app while connected to Wi-Fi.
2. Turn off Wi-Fi AND mobile data (airplane mode).
3. **Expected:** A red banner slides down from the top saying "No internet connection".
4. Turn Wi-Fi back on.
5. **Expected:** Banner slides back up and disappears.

#### Test 8.2 — Stale Data While Offline

1. Open the app and navigate to the Orders tab (loads data).
2. Turn off all connectivity (airplane mode).
3. Navigate away and come back to the Orders tab.
4. **Expected:** Cached data still displays (not a loading spinner or error).

#### Test 8.3 — Offline Mutation Queue

1. As Vendor, open the dashboard with pending orders visible.
2. Turn off connectivity.
3. Tap "Accept" on an order.
4. **Expected:**
   - Order status changes immediately (optimistic update).
   - Banner shows: "No internet · 1 action queued".
5. Turn connectivity back on.
6. **Expected:**
   - Queued mutations fire automatically.
   - Toast appears as the action completes.
   - Banner disappears.

---

### Test Group 9: Skeleton Loading

#### Test 9.1 — Verify Skeleton Screens

Clear the app's cache or sign in fresh. On each of these screens, observe the loading state:

- [ ] **Customer Home** → Should show vendor card-shaped skeletons (not a spinner).
- [ ] **Customer Orders** → Should show order card-shaped skeletons.
- [ ] **Customer Billing** → Should show billing card skeletons with a total card shape.
- [ ] **Vendor Dashboard** → Should show stat card skeletons + order card skeletons.
- [ ] **Vendor Kitchen** → Should show profile card + menu item skeletons.
- [ ] **Vendor Analytics** → Should show metric grid skeletons.

---

### Test Group 10: Toast Notifications

#### Test 10.1 — Success Toasts

Perform these actions and verify a green success toast appears at the top of the screen:

- [ ] Place an order → "Order placed successfully! 🎉"
- [ ] Cancel an order → "Order cancelled"
- [ ] Update delivery address → "Address updated"
- [ ] Accept order (vendor) → "Order accepted"
- [ ] Deliver order (vendor) → "Order delivered"
- [ ] Bulk accept/deliver → "X orders updated"
- [ ] Add menu item → "Menu item added"
- [ ] Edit menu item → "Menu item updated"

#### Test 10.2 — Error Toasts

- [ ] Try to place an order with network disconnected (after optimistic + reconnect fails) → red error toast.
- [ ] Try to save an empty address → "Address cannot be empty" warning toast.

---

### Test Group 11: Analytics (Vendor)

#### Test 11.1 — Dashboard Stats

1. Sign in as Vendor.
2. Go to the Analytics tab.
3. **Expected:** Shows this month's stats:
   - Total revenue
   - Total orders
   - Customer count
   - Order breakdown
4. **Verify:** Numbers make sense given the test orders you've placed.

---

### Test Group 12: Push Notifications (Requires Development Build)

> Skip this group if you're still using Expo Go. Come back after completing Task 1 and Task 2.

#### Test 12.1 — Permission Request

1. Open the development build for the first time.
2. **Expected:** A system dialog asks "TheLSC would like to send you notifications."
3. Tap "Allow".
4. **Verify** in Metro console: Log shows `[Push] Expo push token: ExponentPushToken[...]`

#### Test 12.2 — Token Registration

1. After allowing notifications, check the backend database.
2. Find the push_subscriptions table.
3. **Expected:** A new row with:
   - `user_id` = your user's ID
   - `endpoint` = `expo:ExponentPushToken[xxxxx]`
   - `device_type` = `android` or `ios`

#### Test 12.3 — Receive Notification (App Open)

1. As Customer, have the app open on the home screen.
2. On the website, sign in as Vendor and accept the customer's order.
3. **Expected:** An in-app notification banner slides down from the top.

#### Test 12.4 — Receive Notification (App in Background)

1. As Customer, minimize the app (press home button, don't swipe away).
2. On the website, sign in as Vendor and accept the customer's order.
3. **Expected:** A system notification appears in the notification tray.

#### Test 12.5 — Tap Notification → Navigate

1. Receive a notification (Test 12.4).
2. Tap the notification.
3. **Expected:** App opens and navigates directly to the relevant order detail screen.

#### Test 12.6 — Notification Badge

1. Receive a notification.
2. Open the app.
3. **Expected:** The bell icon in the header shows a red badge with the unread count.

#### Test 12.7 — Sign Out → Token Cleanup

1. Sign out.
2. **Expected:** The push token is unregistered from the backend (row deleted from push_subscriptions).

---

### Results Template

Once you complete testing, record results here:

```
# E2E Test Results — [DATE]

## Authentication
- [ ] 1.1 Customer Sign In: PASS / FAIL — Notes:
- [ ] 1.2 Vendor Sign In: PASS / FAIL — Notes:
- [ ] 1.3 Sign Out: PASS / FAIL — Notes:
- [ ] 1.4 Session Persistence: PASS / FAIL — Notes:

## Vendor Discovery
- [ ] 2.1 Search by Pincode: PASS / FAIL — Notes:
- [ ] 2.2 Vendor Details: PASS / FAIL — Notes:
- [ ] 2.3 Empty Search: PASS / FAIL — Notes:

## Cart & Checkout
- [ ] 3.1 Add Items: PASS / FAIL — Notes:
- [ ] 3.2 Remove Items: PASS / FAIL — Notes:
- [ ] 3.3 Place Order: PASS / FAIL — Notes:
- [ ] 3.4 Cutoff Validation: PASS / FAIL — Notes:

## Order Management
- [ ] 4.1 Vendor Sees Order: PASS / FAIL — Notes:
- [ ] 4.2 Vendor Accepts (Mobile): PASS / FAIL — Notes:
- [ ] 4.3 Status Sync to Customer: PASS / FAIL — Notes:
- [ ] 4.4 Vendor Delivers: PASS / FAIL — Notes:
- [ ] 4.5 Customer Cancels: PASS / FAIL — Notes:
- [ ] 4.6 Bulk Actions: PASS / FAIL — Notes:
- [ ] 4.7 Website → Mobile Sync: PASS / FAIL — Notes:

## Billing
- [ ] 5.1 Billing Summary: PASS / FAIL — Notes:
- [ ] 5.2 Billing Matches Website: PASS / FAIL — Notes:

## Kitchen
- [ ] 6.1 View Menu: PASS / FAIL — Notes:
- [ ] 6.2 Add Item: PASS / FAIL — Notes:
- [ ] 6.3 Edit Item: PASS / FAIL — Notes:
- [ ] 6.4 Toggle Availability: PASS / FAIL — Notes:

## Profile
- [ ] 7.1 Customer Updates Address: PASS / FAIL — Notes:
- [ ] 7.2 Vendor Updates Profile: PASS / FAIL — Notes:

## Offline
- [ ] 8.1 Offline Banner: PASS / FAIL — Notes:
- [ ] 8.2 Stale Data: PASS / FAIL — Notes:
- [ ] 8.3 Offline Mutation Queue: PASS / FAIL — Notes:

## Skeleton Loading
- [ ] 9.1 All Screens: PASS / FAIL — Notes:

## Toast Notifications
- [ ] 10.1 Success Toasts: PASS / FAIL — Notes:
- [ ] 10.2 Error Toasts: PASS / FAIL — Notes:

## Analytics
- [ ] 11.1 Dashboard Stats: PASS / FAIL — Notes:

## Push Notifications (Dev Build Only)
- [ ] 12.1 Permission: PASS / FAIL / SKIP — Notes:
- [ ] 12.2 Token Registration: PASS / FAIL / SKIP — Notes:
- [ ] 12.3 In-App Notification: PASS / FAIL / SKIP — Notes:
- [ ] 12.4 Background Notification: PASS / FAIL / SKIP — Notes:
- [ ] 12.5 Tap → Navigate: PASS / FAIL / SKIP — Notes:
- [ ] 12.6 Badge Count: PASS / FAIL / SKIP — Notes:
- [ ] 12.7 Sign Out Cleanup: PASS / FAIL / SKIP — Notes:
```

---

## Production Readiness Summary

Once all tests pass, the app is considered **functionally production-ready**. The remaining work would be:

- **UI polish** (animations, typography refinement, color tweaks)
- **App Store / Play Store listing** (screenshots, description, privacy policy)
- **EAS production build** with real credentials
- **Sentry error tracking** (to be added later)
- **Image support** (vendor avatars, menu photos — optional for launch)
- **i18n** (Hindi + regional languages — post-launch)
