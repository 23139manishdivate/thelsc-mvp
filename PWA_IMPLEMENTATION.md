# PWA and Notification System Documentation

## Overview

This document describes the Progressive Web App (PWA) and Notification System implementation for TheLSC. The system provides native-like notification delivery across all platforms and scenarios.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     Frontend (Next.js)                          │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │ NotificationCtx │  │ RealtimeManager │  │ Service Worker  │  │
│  │   (State)       │◄─┤   (SSE)         │  │   (sw.js)       │  │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘  │
│           │                    │                    │           │
└───────────┼────────────────────┼────────────────────┼───────────┘
            │                    │                    │
            ▼                    ▼                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Backend (FastAPI)                           │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  │
│  │ notifications/  │  │ realtime/       │  │ push/           │  │
│  │   (REST API)    │  │   (SSE)         │  │   (Web Push)    │  │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘  │
│           │                    │                    │           │
│           └────────────────────┼────────────────────┘           │
│                                │                                │
│                    ┌───────────┴───────────┐                    │
│                    │ NotificationService   │                    │
│                    │ (Core Logic)          │                    │
│                    └───────────────────────┘                    │
└─────────────────────────────────────────────────────────────────┘
```

## Notification Delivery Channels

| Channel | Use Case | Latency | Reliability |
|---------|----------|---------|-------------|
| SSE (Real-time) | App is open | Instant | High |
| Web Push | App is closed/background | ~2s | High |
| Polling (Fallback) | SSE unavailable | 30s | Medium |
| In-App Toast | User is on the page | Instant | High |

## Files and Components

### Frontend

| File | Purpose |
|------|---------|
| `public/sw.js` | Service worker with push, background sync, caching, snooze |
| `app/manifest.ts` | PWA manifest with shortcuts and icons |
| `app/_components/service-worker-registration.tsx` | SW registration with update prompts |
| `lib/realtime.ts` | SSE connection manager |
| `lib/push-notifications.ts` | Push subscription utilities |
| `lib/offline-queue.ts` | IndexedDB for offline orders/notifications |
| `contexts/NotificationContext.tsx` | State management, SSE integration |
| `components/NotificationBell.tsx` | Notification dropdown UI |
| `components/NotificationSettings.tsx` | User preferences UI |
| `components/NotificationPermissionPrompt.tsx` | Permission request UI |
| `components/NotificationAnalyticsDashboard.tsx` | Vendor analytics dashboard |

### Backend

| File | Purpose |
|------|---------|
| `app/routers/notifications.py` | REST API for notifications |
| `app/routers/push.py` | Push subscription management |
| `app/routers/realtime.py` | SSE endpoint for real-time delivery |
| `app/routers/scheduled_notifications.py` | Scheduled announcements & A/B testing |
| `app/services/notification_service.py` | Core business logic |
| `app/services/notification_analytics.py` | Delivery tracking & statistics |
| `app/services/scheduled_notifications.py` | Background scheduler for reminders |
| `app/services/fcm_service.py` | Firebase Cloud Messaging integration |
| `app/services/redis_pubsub.py` | Multi-instance support via Redis |
| `app/models.py` | Database models (incl. ScheduledNotification) |

## Configuration

### Environment Variables

**Backend (.env)**:

```env
# Push Notifications - VAPID Keys
VAPID_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
VAPID_PUBLIC_KEY=base64-encoded-public-key
VAPID_CLAIMS_EMAIL=mailto:support@thelsc.in
```

**Frontend (.env.local)**:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=base64-encoded-public-key
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

### Generating VAPID Keys

```bash
cd backend
python generate_vapid_keys.py
```

Copy the output keys to your environment files.

## Notification Types

| Type | Recipient | Critical | Description |
|------|-----------|----------|-------------|
| `new_order` | Vendor | Yes | New order placed |
| `order_accepted` | Customer | No | Vendor accepted order |
| `order_delivered` | Customer | No | Order marked delivered |
| `order_cancelled_by_vendor` | Customer | Yes | Vendor cancelled order |
| `order_cancelled_by_customer` | Vendor | No | Customer cancelled order |
| `vendor_unavailable_lunch` | Customer | Yes | Vendor unavailable for lunch |
| `vendor_unavailable_dinner` | Customer | Yes | Vendor unavailable for dinner |
| `vendor_unavailable_full_day` | Customer | Yes | Vendor unavailable all day |
| `system_announcement` | All | No | Platform announcements |
| `welcome` | New user | No | Welcome message |

## Features

### Real-Time Delivery (SSE)

- Instant notification delivery when app is open
- Automatic reconnection with exponential backoff
- Falls back to polling if SSE unavailable
- Heartbeat keeps connection alive

### Push Notifications

- Works when app/browser is closed
- Action buttons for quick responses
- Critical notifications require interaction
- Vibration patterns for urgency
- App badge support

### Background Sync

- Queues notifications when offline
- Syncs when connection restored
- Periodic background fetch (where supported)

### Offline Support

- Network-first caching strategy
- Offline fallback page
- Key routes precached

## Service Worker Features

### Caching Strategy

```javascript
// Network-first with cache fallback
// Precached routes: /, /offline, /customer, /vendor, /login, /register
```

### Background Sync Tags

- `notification-sync` - Sync notifications when online
- `order-sync` - Sync pending orders when online

### Periodic Sync

- `check-notifications` - Check for new notifications every 15 minutes

## Platform Support

| Platform | Install | Push | Offline |
|----------|---------|------|---------|
| Android Chrome | Auto prompt | Yes | Yes |
| Android Samsung | Auto prompt | Yes | Yes |
| iOS Safari 16.4+ | Manual (Add to Home Screen) | Yes* | Yes |
| iOS Safari <16.4 | Manual | No | Yes |
| Chrome Desktop | Auto prompt | Yes | Yes |
| Edge Desktop | Auto prompt | Yes | Yes |
| Firefox | Manual | Yes | Yes |
| Safari macOS | No | No | Yes |

*iOS requires app to be added to home screen first

## Testing

### Local Development

1. Start backend:

   ```bash
   cd backend
   source venv/bin/activate
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

2. Start frontend:

   ```bash
   cd frontend
   npm run dev
   ```

3. Test in Chrome DevTools:
   - Application > Service Workers
   - Application > Manifest
   - Application > Storage > Cache Storage

### Testing Push Notifications

1. Enable notifications in the app
2. Create an order (as customer)
3. Vendor should receive push notification
4. Works even if vendor's browser is closed

### Testing SSE

1. Open browser network tab
2. Filter by "EventStream"
3. Should see `/realtime/events` connection
4. Create events and watch them arrive in real-time

### Lighthouse PWA Audit

1. Open Chrome DevTools
2. Go to Lighthouse tab
3. Select "Progressive Web App"
4. Run audit - should pass all criteria

## Troubleshooting

### Push notifications not working

1. Check VAPID keys are configured in both frontend and backend
2. Verify service worker is registered (DevTools > Application)
3. Check notification permission is granted
4. Verify push subscription exists in database

### SSE not connecting

1. Check CORS configuration allows SSE
2. Verify authentication token is valid
3. Check for proxy/CDN buffering issues (X-Accel-Buffering: no)

### Service worker not updating

1. Hard refresh (Ctrl+Shift+R)
2. Clear storage in DevTools
3. Unregister SW and refresh

### Offline mode not working

1. Ensure routes are in PRECACHE_URLS
2. Check cache exists in DevTools
3. Verify network-first strategy is working

## Security Considerations

1. **VAPID Keys**: Keep private key secret, only expose public key to frontend
2. **SSE Auth**: Connections require valid JWT token
3. **Push Payload**: Minimal data, no sensitive info
4. **Subscription Cleanup**: Invalid subscriptions removed automatically

## Recently Implemented Features

1. ✅ **Firebase Cloud Messaging**: FCM integration for better Android/iOS delivery
2. ✅ **Redis Pub/Sub**: Multi-instance SSE support (implemented)
3. ✅ **Notification Analytics**: Track delivery, clicks, and engagement
4. ✅ **Rich Notifications**: Images, action buttons, vibration patterns
5. ✅ **Scheduled Notifications**: Vendor can schedule announcements
6. ✅ **A/B Testing**: Test different notification variants
7. ✅ **Notification Snooze**: Remind me later functionality
8. ✅ **Quick Actions**: Accept order directly from notification
9. ✅ **Delivery Confirmation**: Track when notifications are seen
10. ✅ **Duplicate Prevention**: Idempotency check for notifications

## Future Enhancements

1. **AI-Powered Smart Timing**: Send at optimal engagement times
2. **SMS Fallback**: For critical notifications when push fails
3. **WhatsApp Business API**: Order updates via WhatsApp
4. **In-App Notification Center**: Full-page notification history view
5. **Custom Sounds**: Vendor-uploaded notification sounds
