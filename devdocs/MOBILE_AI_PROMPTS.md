# TheLSC Mobile — AI Agent Prompt Library

## Ultimate Prompts for AI-Assisted Mobile Development

> **Purpose**: A curated collection of battle-tested prompts for AI coding agents (Cursor, Antigravity, Claude Code, etc.) to build the TheLSC React Native + Expo mobile application with maximum quality, speed, and consistency.
>
> **How to Use**: Copy-paste the relevant prompt into your AI agent. Each prompt is self-contained and references the documentation files for context. The **Initialization Prompt** (Section 1) should be used FIRST to establish the agent's full context. Then use prompts from the **Prompt Library** (Section 2) as needed during development.
>
> **Last Updated**: February 23, 2026

---

## Table of Contents

1. [The Initialization Prompt](#1-the-initialization-prompt)
2. [Prompt Library — Categorized](#2-prompt-library)
   - [Architecture & Setup](#21-architecture--setup)
   - [Feature Implementation](#22-feature-implementation)
   - [Code Quality & Patterns](#23-code-quality--patterns)
   - [Testing & Debugging](#24-testing--debugging)
   - [Performance](#25-performance)
   - [UI/UX Polish](#26-uiux-polish)
   - [Navigation & Routing](#27-navigation--routing)
   - [State Management](#28-state-management)
   - [Backend Integration](#29-backend-integration)
   - [Pre-Release](#210-pre-release)

---

## 1. The Initialization Prompt

> **When to use**: At the START of every new conversation/session with the AI agent. This establishes full project context and prevents the agent from making assumptions.

```markdown
# ROLE & CONTEXT

You are an expert senior React Native + Expo mobile developer working on TheLSC — a tiffin service ordering platform connecting customers with local food vendors in India. You write production-grade, modular, type-safe TypeScript code.

## PROJECT STATE — CONTINUATION, NOT GREENFIELD

This is NOT a new project. Development was underway with older documentation. The documentation has now been completely rewritten with verified, up-to-date backend analysis. Your job is to **audit the current codebase against the new documentation**, identify gaps/misalignments, and continue building from where it was left off — NOT start over.

## DOCUMENTATION — YOUR SOURCE OF TRUTH

Before writing any code, you MUST read and internalize these documents in order. They are the verified source of truth (February 2026):

1. **`devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`** — The complete development blueprint. Contains:
   - Architecture overview, system context diagram, and constraints
   - Auth flow (Clerk Expo SDK → user sync → role-based routing)
   - API client setup (Axios + Clerk JWT injection)
   - All API modules (customer, vendor, notifications, push)
   - State management strategy (React Query for server, Zustand for client)
   - Cart store, notification hooks, offline queue
   - Complete web-to-mobile translation matrix
   - 7 critical business rules the UI must respect
   - Full type system shared with backend

2. **`devdocs/MOBILE_API_REFERENCE.md`** — Every backend endpoint with:
   - Request/response schemas verified against actual backend code
   - ⚠️ CRITICAL: Notification "mark-as-read" actually DELETES (not marks read)
   - Valid order status transitions (pending → accepted/cancelled_by_vendor, accepted → delivered/cancelled_by_vendor)
   - Error codes, rate limiting tiers, and header contracts

3. **`devdocs/MOBILE_BACKEND_CHECKLIST.md`** — Backend changes required before mobile launch:
   - 🔴 Expo Push Notification support (not yet implemented in backend)
   - 🔴 CORS and Clerk Authorized Parties updates
   - 🔴 Notification delete-vs-read behavior decision
   - Pagination gaps, rate limiting status

4. **`devdocs/PRODUCT_AND_ARCHITECTURE_FOUNDATION.md`** — Strategic product context, user personas, domain model deep dive

## TECH STACK

- **Framework**: React Native + Expo (managed workflow, Expo Router)
- **Language**: TypeScript (strict mode, no `any`)
- **Navigation**: Expo Router (file-based)
- **Server State**: @tanstack/react-query v5
- **Client State**: Zustand with AsyncStorage persistence
- **HTTP**: Axios with Clerk JWT interceptor
- **Auth**: @clerk/clerk-expo + expo-secure-store
- **Notifications**: expo-notifications + expo-device
- **Lists**: @shopify/flash-list
- **Animations**: react-native-reanimated
- **Styling**: StyleSheet.create() (no NativeWind/Tailwind unless explicitly requested)

## CODE STANDARDS (NON-NEGOTIABLE)

1. **TypeScript strict** — No `any`, no `@ts-ignore`. Use proper generics.
2. **Functional components only** — No class components ever.
3. **Named exports** — No default exports (except route pages required by Expo Router).
4. **Separation of concerns** — Hooks for logic, components for UI, stores for state, API modules for data fetching.
5. **Error boundaries** — Every screen wrapped in error boundary.
6. **Loading states** — Every data-dependent screen has skeleton/loading state.
7. **Empty states** — Every list has an empty state component.
8. **Accessibility** — All interactive elements have `accessibilityLabel` and `accessibilityRole`.
9. **Memoization** — Use `React.memo` on list items, `useCallback` on handlers passed as props, `useMemo` on expensive computations.
10. **No inline styles** — All styles in `StyleSheet.create()` at the bottom of the file.

## ARCHITECTURE RULES

- **One component per file** — Max 200 lines per component file. Split if larger.
- **Custom hooks** — Extract hooks into `hooks/` directory. Name with `use` prefix.
- **API modules** — Mirror the exact structure from MOBILE_IMPLEMENTATION_GUIDE.md Section 4.
- **Query keys** — Follow the convention: `['domain', 'resource', ...params]` (e.g., `['customer', 'orders']`).
- **Mutations** — Always invalidate relevant queries on success. Use optimistic updates for status changes.
- **Error handling** — API errors handled in hooks (not components). Show user-facing toast on failure.
- **Business rules** — All 7 rules from Section 13 of the Implementation Guide must be enforced in the UI.

## FIRST STEPS

1. Read ALL four documentation files listed above.
2. Audit the current mobile app codebase against the updated documentation.
3. List what exists vs. what's missing or misaligned.
4. Present a prioritized action plan for what to build/fix next.
5. Wait for my approval before coding.

DO NOT assume, guess, or hallucinate. If something is ambiguous, ask me before proceeding. Reference specific sections of the documentation when making decisions.
```

---

## 2. Prompt Library

### 2.1 Architecture & Setup

---

#### 🔧 P-01: Audit Current Codebase Against New Docs

```markdown
Audit the current mobile app codebase against the updated documentation in `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md` and `devdocs/MOBILE_API_REFERENCE.md`.

For each area, report:
1. ✅ Implemented correctly
2. ⚠️ Exists but needs updating (specify what's wrong)
3. ❌ Missing entirely

Areas to audit:
- [ ] Project structure (vs Section 2.2 of Implementation Guide)
- [ ] Environment variables (vs Section 2.3)
- [ ] Auth flow — Clerk setup, token cache, user sync (vs Section 3)
- [ ] API client — base URL, interceptors, headers (vs Section 4.1)
- [ ] API modules — customer, vendor, notifications, push (vs Sections 4.2-4.4)
- [ ] Type definitions — models.ts, api.ts (vs Section 14)
- [ ] State management — React Query setup, Zustand stores (vs Section 5)
- [ ] Navigation structure — tab layouts, auth guard (vs Section 6)
- [ ] Cart store — persistence, operations (vs Section 5.3)
- [ ] Notification registration and push handling (vs Section 9)
- [ ] Business rule enforcement in UI (vs Section 13)

Present results as a table, then recommend the top 5 highest-priority fixes.
```

---

#### 🔧 P-02: Align API Client with Backend

```markdown
Read `devdocs/MOBILE_API_REFERENCE.md` completely.

Now compare our current API client setup against the EXACT specification in the doc:

1. **Base URL**: Must be `EXPO_PUBLIC_API_URL` and MUST use `/api/v1` prefix
2. **Auth header**: `Authorization: Bearer <clerk_jwt>` with 3s timeout
3. **Platform headers**: `X-Client-Platform` (ios/android) and `X-Client-Version`
4. **Response interceptor**: Handle 401 (session expired), 429 (rate limited), 503 (service unavailable)
5. **Request timeout**: 15 seconds

Update `lib/api/client.ts` to match the specification exactly. Show me the diff.
```

---

#### 🔧 P-03: Sync Type Definitions

```markdown
Our TypeScript types must EXACTLY match the backend Pydantic schemas.

Read Section 14 of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md` and the complete response schemas in `devdocs/MOBILE_API_REFERENCE.md`.

Compare with our current `lib/types/models.ts` and `lib/types/api.ts`. For each type:
- If missing: create it
- If wrong: fix it (show the diff)
- If extra fields: keep them only if the mobile UI uses them

Key types to verify:
- OrderStatus (5 values, not 3 or 4)
- NotificationType (12 values)
- VendorAvailabilityDisplay (today + tomorrow)
- CartItem (menu_item + quantity)
- BillingResponse (customer) vs BillingResponse (vendor) — DIFFERENT shapes!
- VendorCustomerDirectoryItem (not same as VendorCustomerResponse)

Pay special attention to the billing schemas — the vendor billing returns `total_revenue` + `order_count`, while customer billing returns `total_due` + `order_count` + `vendor_groups[]`.
```

---

### 2.2 Feature Implementation

---

#### 🛠️ P-04: Implement Customer Vendor Discovery Screen

```markdown
Build the Customer Home (Vendor Discovery) screen following these specs:

**Documentation**: Section 7 of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`, endpoints from `devdocs/MOBILE_API_REFERENCE.md` Section 2.1.

**Requirements**:
1. Pincode input field at top with 300ms debounce search
2. Vendor list using `@shopify/flash-list` with estimated item size
3. Each vendor card shows:
   - Business name, address
   - Service areas as tags
   - Today's availability badge (lunch ✅/❌, dinner ✅/❌)
   - Cutoff times if set
4. Tapping a vendor card opens modal route `/(modals)/menu/[vendorId]`
5. "Set as Default" button on each card (respect vendor lock — check `/customer/vendor-lock-status`)
6. Pull-to-refresh
7. Skeleton loading state (3 placeholder cards)
8. Empty state when no vendors match pincode

**Business Rules** (from Section 13):
- Show vendor lock progress bar if default vendor is set: `monthly_order_count / 21`
- Disable "Change Vendor" if `is_locked = true`
- No availability record = AVAILABLE (default). Show green badges.

**Query hook**: Use the `useVendors(pincode)` pattern from Section 7.1.

Generate the complete screen with component, hook, and styles. Follow all code standards from initialization prompt.
```

---

#### 🛠️ P-05: Implement Vendor Order Management Screen

```markdown
Build the Vendor Orders screen (primary tab) following these specs:

**Documentation**: Section 8 of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`, endpoints from `devdocs/MOBILE_API_REFERENCE.md` Section 3.3.

**Requirements**:
1. Date picker at top (today by default, can scroll to previous days)
2. Order list using `@shopify/flash-list` grouped by meal type (lunch/dinner)
3. Each order card shows:
   - Customer name, address
   - Items with quantities and prices (`price_at_time`, NOT current menu price)
   - Total amount
   - Status badge (color-coded: pending=yellow, accepted=blue, delivered=green, cancelled=red)
   - Action buttons based on valid transitions:
     - Pending → "Accept" button + "Cancel" button
     - Accepted → "Deliver" button + "Cancel" button
     - Delivered/Cancelled → No action buttons
4. "Cancel" requires a cancellation_reason (mandatory text input in bottom sheet)
5. Bulk actions: "Accept All Pending" and "Deliver All Accepted" buttons at top
6. Poll every 30 seconds for new orders (`refetchInterval: 30000`)
7. Haptic feedback on order status change
8. Optimistic updates for status changes
9. Pull-to-refresh
10. Skeleton loading and empty state

**Business Rules**:
- Valid transitions: pending → accepted|cancelled_by_vendor, accepted → delivered|cancelled_by_vendor
- cancellation_reason is REQUIRED when cancelling as vendor

Generate the complete screen with components, hooks, and styles. Split into sub-components if the file exceeds 200 lines.
```

---

#### 🛠️ P-06: Implement Cart & Order Placement Flow

```markdown
Build the complete Cart → Order Placement flow:

**Documentation**: Section 5.3 (Cart Store) and Section 7.2 (Order Mutations) of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`.

**Requirements**:
1. **Cart Store** (Zustand + AsyncStorage persist):
   - addItem, removeItem, updateQuantity, clearCart
   - totalAmount, totalItems computed values
   - Cart persists across app restarts

2. **Cart UI**:
   - Floating cart badge on vendor menu screen showing item count
   - Cart bottom sheet or screen showing all items
   - Quantity +/- controls for each item
   - Swipe-to-remove on each item
   - Running total at bottom
   - "Place Order" button

3. **Order Placement**:
   - Meal type selector (lunch/dinner) — enforce cutoff times
   - Show countdown: "X hours Y minutes until [lunch/dinner] cutoff"
   - Disable ordering if past cutoff time
   - Delivery address field (pre-filled from customer profile)
   - Loading state during submission
   - Success: clear cart, haptic feedback, navigate to orders tab
   - Error: show toast with backend error message

4. **Business Rules** (CRITICAL):
   - Check cutoff times client-side before calling API
   - If vendor has no cutoff times set → show "Vendor not accepting orders"
   - Vendor must be `is_active = true`
   - If vendor lock active, vendor_id must match default vendor
   - backend validates all this too, but good UX = client-side check first

Generate cart store, cart component, order placement screen, and all hooks.
```

---

#### 🛠️ P-07: Implement Push Notification System

```markdown
Build the complete push notification system:

**Documentation**: Section 9 of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`.

**⚠️ CRITICAL BACKEND NOTE** (from `devdocs/MOBILE_BACKEND_CHECKLIST.md`):
The backend does NOT yet support Expo push tokens. The `_send_single_push()` method only handles VAPID Web Push. Backend item #1 must be resolved first. However, we should build the mobile side NOW so it's ready.

**Requirements**:
1. **Registration**:
   - Request permission on first authenticated launch
   - Get Expo push token via `Notifications.getExpoPushTokenAsync()`
   - Send to backend: `POST /push/subscribe` with `endpoint: "expo:<token>"`
   - Re-register on app foreground if token changes
   - Android notification channel: "orders" with HIGH importance

2. **Notification Handler**:
   - `setNotificationHandler` to show alerts, play sound, set badge
   - Badge count synced with `GET /notifications/unread-count`

3. **Tap Handling**:
   - `new_order` → navigate vendor to orders tab
   - `order_accepted`, `order_delivered`, `order_cancelled_by_vendor` → navigate customer to orders tab
   - `vendor_unavailable_*` → navigate customer to vendor discovery

4. **Notification List Screen**:
   - Fetch from `GET /notifications/`
   - Grouped by date (Today, Yesterday, Earlier)
   - Swipe-to-dismiss (calls PUT /notifications/{id}/read — which DELETES it)
   - "Clear All" button (calls PUT /mark-all-read — which DELETES ALL)
   - ⚠️ Show confirmation dialog before "Clear All" since it's destructive

5. **Preferences Screen**:
   - Toggle push_enabled, in_app_enabled
   - Per-type toggles (but DISABLE toggles for critical types: new_order, order_cancelled_by_vendor, vendor_unavailable_*)
   - Show "Cannot disable" label for critical notification types

Generate all notification utilities, hooks, and screens.
```

---

### 2.3 Code Quality & Patterns

---

#### ✨ P-08: Code Review & Refactor Pass

```markdown
Perform a comprehensive code quality review of the current codebase. For each file:

1. **TypeScript strictness**: Find any `any`, `@ts-ignore`, untyped parameters, missing return types
2. **Component size**: Flag any component > 200 lines that should be split
3. **Inline styles**: Find any inline `style={{}}` that should be in StyleSheet
4. **Missing memoization**: Find list item components not wrapped in React.memo
5. **Missing error handling**: Find API calls without try/catch or error states
6. **Missing loading states**: Find screens that fetch data but don't show loading UI
7. **Missing empty states**: Find lists that don't handle empty arrays
8. **Missing accessibility**: Find touchable/pressable elements missing accessibilityLabel
9. **Hardcoded strings**: Find any hardcoded API URLs, colors not in theme, magic numbers
10. **Console.log**: Find any console.log left in code (should use proper logger)

For each issue found, provide:
- File path and line number
- What's wrong
- The fix (as a diff)

Prioritize fixes by impact: P0 (crashes/bugs), P1 (poor UX), P2 (code quality), P3 (style).
```

---

#### ✨ P-09: Extract Reusable Components

```markdown
Analyze the codebase for repeated UI patterns that should be extracted into reusable components in `components/ui/`. 

Look for these common patterns:
1. **Card** — Rounded container with shadow and padding (used in order cards, vendor cards)
2. **Badge** — Small status indicator (order status, availability)
3. **StatusButton** — Action button with loading state + disabled state
4. **EmptyState** — Icon + title + subtitle + optional CTA button
5. **SkeletonLoader** — Animated placeholder matching the shape of each card type
6. **PullToRefresh** — Consistent pull-to-refresh wrapper with branded color
7. **SectionHeader** — Section title with optional "See All" link
8. **CountdownTimer** — Displays "Xh Ym until cutoff" and auto-updates
9. **PriceDisplay** — Formatted Indian Rupee display (₹ prefix, 2 decimal places)
10. **ConfirmDialog** — Bottom sheet dialog with title, message, confirm/cancel buttons

For each component:
- Create it with proper TypeScript props interface
- Use StyleSheet.create for all styles
- Include accessibilityLabel and accessibilityRole
- Export as named export
- Add JSDoc comment with usage example
```

---

#### ✨ P-10: Create Design System Constants

```markdown
Create a comprehensive design system in `constants/theme.ts`.

This must include:
1. **Colors** — Primary (emerald/green brand), secondary, backgrounds, text colors, status colors (success, warning, error, info), and semantic aliases
2. **Typography** — Font sizes (xs through 3xl), font weights, line heights. Use Inter or system font
3. **Spacing** — 4px base unit scale (xs=4, sm=8, md=16, lg=24, xl=32, 2xl=48)
4. **Border Radius** — sm=6, md=12, lg=16, xl=24, full=9999
5. **Shadows** — Card shadow, elevated shadow, pressed shadow (with iOS shadow + Android elevation)
6. **Animation durations** — fast=150ms, normal=300ms, slow=500ms
7. **Z-Index** — Layers: base=0, card=10, header=100, modal=1000, toast=9999
8. **Breakpoints** — Phone vs tablet detection
9. **Status Colors** — Map OrderStatus to colors: pending=#eab308, accepted=#3b82f6, delivered=#22c55e, cancelled=#ef4444
10. **Notification Colors** — Map NotificationType to colors/icons

Export everything as typed constants. Make the dark theme the default (the web app uses dark mode).
Use `as const` assertions for type safety.
```

---

### 2.4 Testing & Debugging

---

#### 🧪 P-11: Generate Test Suite for API Modules

```markdown
Generate comprehensive test suites for all API modules using Jest.

**For each module** (`lib/api/customer.ts`, `lib/api/vendor.ts`, `lib/api/notifications.ts`, `lib/api/auth.ts`):

1. Mock `apiClient` using `jest.mock('./client')`
2. Test every function in the module:
   - Happy path (200 response, correct data returned)
   - Error handling (401, 404, 422, 500)
   - Query parameter passing
   - Request body shape
3. Verify the correct HTTP method and URL is called
4. Verify Authorization header is attached

**Key test cases to include**:
- `customerApi.placeOrder()` — verify request body matches `OrderCreate` schema
- `vendorApi.updateOrderStatus()` — verify cancellation_reason is included for cancellations
- `notificationsApi.markAsRead()` — test that it handles the DELETE behavior
- `pushApi.subscribe()` — verify `expo:<token>` format for endpoint

Use describe/it blocks with clear test names. Use `beforeEach` to reset mocks.
```

---

#### 🧪 P-12: Generate Test Suite for Zustand Stores

```markdown
Generate test suites for all Zustand stores.

**Cart Store** (`stores/cart.ts`):
- Adding item increases totalItems and totalAmount
- Adding same item increases quantity (doesn't duplicate)
- Removing item decreases totalItems
- updateQuantity to 0 removes item
- clearCart empties everything
- Persistence: mock AsyncStorage and verify save/load

**Auth Store** (if exists):
- Setting user populates role
- Clearing user resets all fields
- Role-based checks work correctly

Use `@testing-library/react-hooks` for hook testing if needed.
Provide clear, descriptive test names.
```

---

### 2.5 Performance

---

#### ⚡ P-13: Performance Optimization Pass

```markdown
Perform a performance optimization pass across the entire codebase.

**Check and fix**:

1. **Lists**: 
   - All lists using `@shopify/flash-list` (not FlatList)?
   - `estimatedItemSize` set on all FlashLists?
   - `keyExtractor` using stable IDs (not array index)?
   - List item components wrapped in `React.memo` with ID comparator?

2. **Re-renders**:
   - Callbacks passed as props wrapped in `useCallback`?
   - Computed values in `useMemo`?
   - No object/array literals in JSX props (e.g., `style={[styles.x, { color: 'red' }]}` — extract to StyleSheet)?

3. **Images**:
   - Using `expo-image` instead of React Native `Image`?
   - `cachePolicy="memory-disk"` set?
   - Proper `contentFit` and dimensions?

4. **React Query**:
   - `staleTime` set appropriately (vendors: 5min, orders: 1min, profile: 10min)?
   - `gcTime` set to prevent garbage collection of commonly accessed data?
   - No unnecessary `refetch` calls in useEffect?

5. **Navigation**:
   - Heavy screens using `React.lazy` with Suspense?
   - Tab screens not re-mounting on tab switch?

6. **Startup**:
   - Minimal work in root layout before first render?
   - Auth check non-blocking for splash screen?

For each optimization found, show the before/after diff.
```

---

### 2.6 UI/UX Polish

---

#### 🎨 P-14: Implement Micro-Animations

```markdown
Add polished micro-animations using react-native-reanimated:

1. **Order status change**: Smooth color transition when order status updates
2. **Cart add**: Scale bounce animation on "Add to Cart" button tap
3. **Pull-to-refresh**: Custom branded loading indicator (not default spinner)
4. **Tab switch**: Smooth icon scale + color transition on tab activation
5. **List item press**: Subtle scale down (0.98) on press, spring back on release
6. **Badge count update**: Pop animation when notification count changes
7. **Skeleton shimmer**: Left-to-right shimmer effect on skeleton loading cards
8. **Bottom sheet**: Spring animation with gesture-based dismissal
9. **Toast notifications**: Slide-in from top with auto-dismiss after 3 seconds
10. **Empty state**: Fade-in with slight upward slide when data loads empty

Use `useSharedValue`, `useAnimatedStyle`, and `withSpring`/`withTiming` from reanimated.
Keep animations under 300ms for responsiveness feel.
Respect `prefers-reduced-motion` accessibility setting.
```

---

#### 🎨 P-15: Dark Theme Implementation

```markdown
Implement a premium dark theme as the default (matching the web app's dark mode).

**Color system**:
- Background: #000000 (pure black for OLED savings)
- Surface/Card: #0a0a0a with subtle border (#1a1a1a)
- Primary accent: Emerald green (#10b981) — matches web brand
- Text primary: #ffffff
- Text secondary: #a1a1aa
- Text muted: #52525b

**Apply to all screens**:
1. SafeAreaView backgrounds
2. Tab bar and header styling
3. Card components
4. Form inputs (dark background, light text, green focus border)
5. Modal overlays (semi-transparent black)
6. Status bar: `light-content`
7. Navigation bar: dark background

Ensure sufficient contrast ratios (WCAG AA: 4.5:1 minimum).
All colors must come from `constants/theme.ts` — no hardcoded values.
```

---

### 2.7 Navigation & Routing

---

#### 🧭 P-16: Implement Complete Navigation Structure

```markdown
Implement the complete Expo Router navigation structure matching Section 6 of `devdocs/MOBILE_IMPLEMENTATION_GUIDE.md`.

**Route structure**:
```

app/
├── _layout.tsx          # Root: ClerkProvider + QueryClientProvider + Zustand
├── index.tsx            # Redirect: authenticated? → role-based tab : login
├── (public)/
│   ├──_layout.tsx      # Stack navigator, no header
│   ├── login.tsx        # Clerk SignIn
│   └── register.tsx     # Clerk SignUp with role selection
├── (auth)/
│   ├── _layout.tsx      # Auth guard: check isAuthenticated + isSynced + role
│   ├── (customer)/
│   │   ├──_layout.tsx  # Bottom tabs: Home, Orders, Billing, Profile
│   │   ├── index.tsx    # Vendor discovery
│   │   ├── orders.tsx   # Order history
│   │   ├── billing.tsx  # Billing by vendor
│   │   └── profile.tsx  # Customer profile
│   └── (vendor)/
│       ├── _layout.tsx  # Bottom tabs: Orders, Kitchen, Customers, Analytics
│       ├── index.tsx    # Today's orders (primary)
│       ├── kitchen.tsx  # Profile + Menu + Availability
│       ├── customers.tsx # Customer directory
│       └── analytics.tsx # Stats dashboard
└── (modals)/
    ├── menu/[vendorId].tsx      # Vendor menu + cart
    ├── order-detail/[id].tsx    # Full order detail
    └── notifications.tsx        # Notification list

```

**Key behaviors**:
- Root `_layout.tsx` wraps EVERYTHING in ClerkProvider, QueryClientProvider, and any global providers
- `(auth)/_layout.tsx` checks: `isAuthenticated` AND `isSynced` before rendering children
- Role-based redirect: vendor → (vendor) tabs, customer → (customer) tabs
- Modal routes use `presentation: 'modal'` in screen options
- Tab configuration matches Section 6.2 of Implementation Guide (icons, colors, labels)

Generate ALL layout files with proper TypeScript types.
```

---

### 2.8 State Management

---

#### 📦 P-17: Implement React Query Layer

```markdown
Implement the complete React Query data fetching layer with proper cache management.

**Setup** (`lib/query-client.ts`):
- staleTime: 2 minutes default
- gcTime: 10 minutes
- retry: 2
- refetchOnWindowFocus: false (use AppState instead)
- refetchOnReconnect: true

**Customer hooks** (`hooks/customer/`):
- useVendors(pincode?) — staleTime: 5min
- useDefaultVendor()
- useVendorLockStatus()
- useVendorMenu(vendorId) — staleTime: 2min, enabled: !!vendorId
- useCustomerOrders() — staleTime: 1min
- useCustomerBilling()
- usePlaceOrder() — mutation, invalidates orders + lock status, clears cart
- useCancelOrder() — mutation with optimistic update

**Vendor hooks** (`hooks/vendor/`):
- useVendorProfile()
- useVendorMenu()
- useVendorOrders(orderDate?) — refetchInterval: 30s
- useUpdateOrderStatus() — mutation, invalidates orders
- useBulkUpdateOrders() — mutation
- useVendorStats(startDate?, endDate?)
- useCustomerDirectory()
- useVendorAvailability()
- useSetAvailability() — mutation, invalidates availability

**Shared hooks** (`hooks/`):
- useNotifications(limit?, unreadOnly?)
- useUnreadCount() — refetchInterval: 30s
- useMarkAsRead() — mutation
- useMarkAllAsRead() — mutation with confirmation

**AppState integration**:
- Refetch active queries when app comes to foreground
- Pause polling when app goes to background

Generate ALL hooks with proper TypeScript types, query key conventions, and error handling.
```

---

### 2.9 Backend Integration

---

#### 🔌 P-18: Implement Offline-First Order Cancellation

```markdown
Implement offline support for order cancellation using the offline queue from Section 10.

**Flow**:
1. User taps "Cancel Order" while offline
2. Show optimistic UI update (order shows as cancelled immediately)
3. Queue the cancellation request in offline queue
4. Show "Pending sync" indicator next to the order
5. When connection restored, process queue
6. If backend rejects (order already delivered, past cutoff), revert UI and show error toast

**Implementation**:
- Use `@react-native-community/netinfo` to detect online/offline
- Use the OfflineQueue from Section 10 of Implementation Guide
- Wrap the `useCancelOrder` mutation to check connectivity first
- Store pending cancellations in AsyncStorage
- Show network status banner at top of screen when offline

This pattern should be reusable for other mutations later (accept order, etc.).
```

---

#### 🔌 P-19: Implement AppState-Based Data Refresh

```markdown
The web app uses SSE (Server-Sent Events) for real-time updates. SSE is NOT suitable for mobile backgrounds.

**Implement the mobile equivalent**:

1. Create `hooks/useAppStateRefresh.ts`:
   - Listen to AppState changes (active, background, inactive)
   - On "active" (app comes to foreground):
     - Refetch orders (both customer and vendor)
     - Refetch unread notification count
     - Refetch vendor availability (if vendor)
   - Only refetch if last fetch was > 30 seconds ago (prevent rapid refetches)

2. Create `hooks/useNetworkStatus.ts`:
   - Track online/offline using NetInfo
   - On reconnect: process offline queue + refetch stale queries
   - Show/hide offline banner

3. Integration:
   - Add `useAppStateRefresh()` in the auth layout (runs for all authenticated screens)
   - Add `useNetworkStatus()` in the root layout
   
Follow React Query's `focusManager` pattern for AppState integration.
```

---

### 2.10 Pre-Release

---

#### 🚀 P-20: Pre-Release Quality Checklist

```markdown
Perform a complete pre-release quality check:

**Functionality**:
- [ ] All screens render without errors
- [ ] Auth flow: login → user sync → role redirect works
- [ ] Customer: search vendors → browse menu → add to cart → place order → view in orders
- [ ] Vendor: see orders → accept → deliver, cancel with reason
- [ ] Vendor: update profile, manage menu, set availability
- [ ] Notifications: permission request, receive, tap to navigate, mark as read
- [ ] Cart persists across app restart
- [ ] Offline: graceful degradation, queued actions sync

**Edge Cases**:
- [ ] Empty states render for all lists (no vendors, no orders, no notifications)
- [ ] Past cutoff time → ordering disabled with proper message
- [ ] Vendor not active → "Not accepting orders" message
- [ ] Vendor lock active → cannot change vendor, shows progress
- [ ] API 401 → Clerk re-authentication triggered
- [ ] API 429 → rate limit toast shown
- [ ] API 500 → generic error toast, not crash

**Performance**:
- [ ] Lists scroll at 60fps (use Perf Monitor in dev)
- [ ] App startup < 3 seconds on mid-range device
- [ ] No memory leaks (check with React DevTools profiler)
- [ ] Images cached properly (no re-downloads)

**Accessibility**:
- [ ] All interactive elements have accessibility labels
- [ ] Screen reader can navigate entire app
- [ ] Minimum touch target: 44x44 points
- [ ] Color contrast: WCAG AA (4.5:1)

**Security**:
- [ ] No secrets in JavaScript bundle
- [ ] Clerk JWT stored in expo-secure-store (not AsyncStorage)
- [ ] API URL from env variable (not hardcoded)

Report each item as PASS ✅, FAIL ❌, or PARTIAL ⚠️ with details.
```

---

#### 🚀 P-21: Generate EAS Build Configuration

```markdown
Create the Expo Application Services (EAS) configuration for building and deploying:

1. `eas.json`:
   - Development profile: internal distribution, simulator build
   - Preview profile: internal TestFlight/internal testing track
   - Production profile: App Store/Play Store submission

2. `app.json` updates:
   - Bundle identifier: `in.thelsc.mobile`
   - Version: 1.0.0
   - Splash screen configuration
   - iOS: Push notification capability, associated domains
   - Android: Notification permissions, adaptive icon
   - Expo Updates: enabled for OTA updates

3. Environment variable mapping for EAS:
   - EXPO_PUBLIC_API_URL per profile
   - EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY per profile
   - EXPO_PUBLIC_SENTRY_DSN per profile

4. Build scripts in package.json:
   - `build:dev`, `build:preview`, `build:prod`
   - `submit:ios`, `submit:android`
```

---

## 3. Pro Tips for Maximum AI Agent Effectiveness

### 🧠 Context Management Gems

| Tip | Why It's Game-Changing |
|-----|----------------------|
| **Start every session with the Initialization Prompt** | The agent loses context between sessions. Re-establishing it costs 30 seconds but prevents hours of misaligned work. |
| **Reference docs by section number** | "See Section 4.2 of MOBILE_IMPLEMENTATION_GUIDE.md" is faster than pasting 200 lines of context. |
| **One feature per conversation** | Keep conversations focused. Start a new conversation for each feature to prevent context pollution. |
| **Show the error, not your guess** | Paste the actual error message, stack trace, and the 10 lines around it. Don't describe it. |
| **Confirm before coding** | End feature requests with "Present your plan first. Wait for my approval before writing code." |

### ⚡ Prompt Engineering Gems

| Tip | Example |
|-----|---------|
| **Specify output format** | "Generate the component, hook, and test in separate code blocks. Label each." |
| **Constrain file size** | "Max 200 lines per file. If it exceeds, split into sub-components." |
| **Request diffs, not rewrites** | "Show me the diff, not the entire file." |
| **Chain prompts** | First: "Plan the implementation." Then: "Now implement step 1." Then: "Now step 2." |
| **Use negative constraints** | "Do NOT use class components, default exports, inline styles, or any type." |
| **Ask for alternatives** | "Show me 2 approaches for this. List pros/cons of each. I'll pick." |

### 🛡️ Quality Guard Rails

| Guard Rail | Implementation |
|------------|---------------|
| **"Before you write code, read [file]"** | Forces the agent to check existing code before generating new code |
| **"Show me the type signature first"** | Catches design issues before implementation |
| **"What queries will this invalidate?"** | Forces thinking about cache coherence |
| **"What happens when offline?"** | Forces graceful degradation design |
| **"What does the empty state look like?"** | Prevents missing UX states |
| **"What accessibility labels are needed?"** | Prevents a11y gaps |

---

*This prompt library is designed to be a living document. Add new prompts as patterns emerge during development.*
