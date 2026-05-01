<![CDATA[# TheLSC — Complete Project Documentation

> **Website:** [www.thelsc.in](https://www.thelsc.in)  
> **Repository:** [github.com/23139manishdivate/thelsc-mvp](https://github.com/23139manishdivate/thelsc-mvp)  
> **Version:** 1.0.0  
> **Last Updated:** 2026-04-18  
> **Author:** Manish Divate / TheLSC Team

---

## Table of Contents

1. [🚀 Project Overview](#-project-overview)
2. [💡 Idea & Vision](#-idea--vision)
3. [🧠 How It Works (High-Level)](#-how-it-works-high-level)
4. [🏗️ System Architecture](#-system-architecture)
5. [🛠️ Tech Stack](#-tech-stack)
6. [📂 Project Structure](#-project-structure)
7. [🔐 Authentication & Security](#-authentication--security)
8. [🔄 Core Features](#-core-features)
9. [⚙️ Setup & Installation](#-setup--installation)
10. [📡 API Documentation](#-api-documentation)
11. [🧪 Testing](#-testing)
12. [🚀 Deployment](#-deployment)
13. [💰 Business Model](#-business-model)
14. [📈 Future Scope](#-future-scope)
15. [⚠️ Challenges & Learnings](#-challenges--learnings)
16. [🤝 Contribution Guide](#-contribution-guide)
17. [📜 License](#-license)

---

## 🚀 Project Overview

### Project Name

**TheLSC** — *The Local Supply Chain*

### Problem Statement

In India, millions of working professionals, students, and people living away from home depend on **tiffin services** — local kitchens that prepare and deliver home-cooked meals daily. This is a massive, unorganized market worth tens of thousands of crores.

**The problem is that the entire tiffin ecosystem is broken:**

| Stakeholder | Pain Point |
|---|---|
| **Customers** | Discovering reliable tiffin vendors is pure word-of-mouth. Managing daily orders, cancellations, and monthly billing happens via scattered WhatsApp messages and phone calls — no structure, no tracking. |
| **Vendors** | Local tiffin operators (mostly age 35–55, non-tech-savvy) lack tools to manage menus, track orders, handle billing, or grow beyond a handful of customers. Their "system" is a notebook and WhatsApp. |
| **The Market** | No dedicated platform exists that addresses the daily, subscription-style nature of tiffin services. Food delivery apps (Swiggy, Zomato) are built for on-demand restaurant delivery — completely wrong model for tiffin. |

### Solution

**TheLSC** is a purpose-built platform that digitizes the entire tiffin workflow:

- **For Customers:** A beautiful, app-like experience (Progressive Web App) to discover vendors by pincode, browse daily menus, place orders, track delivery status, and manage monthly billing — all from their phone's browser or WhatsApp.
- **For Vendors:** A powerful yet simple dashboard to update menus, manage incoming orders (accept/reject/deliver), set availability calendars, track revenue with analytics, and communicate with customers.
- **The Bridge:** TheLSC acts as the invisible "brain" that automates order management, billing, notifications, and analytics — while letting both sides use the tools they're already comfortable with (especially WhatsApp).

### Target Users

| User Type | Profile |
|---|---|
| **Customers** | Working professionals, students, bachelor tenants (age 18–45) in Indian metro cities who need affordable, daily home-cooked meals |
| **Vendors** | Home-based tiffin kitchen operators, small catering businesses, and local food entrepreneurs (age 25–55) who serve 10–200 customers daily |
| **Geography** | Initially targeting Pune and Mumbai; designed to scale to any Indian city |

### Why This Project Matters

1. **Massive Unserved Market:** The Indian tiffin market is estimated at ₹50,000+ crore annually, with virtually zero technology penetration.
2. **Zero Existing Solutions:** Swiggy and Zomato are for restaurants. There is NO "Uber for tiffin" — TheLSC fills this gap.
3. **Social Impact:** Empowers home-based women entrepreneurs and small kitchen operators with technology tools they never had access to.
4. **Capital Efficient:** The WhatsApp-first approach means TheLSC can scale without building expensive consumer mobile apps — riding the existing 500M+ WhatsApp install base in India.

---

## 💡 Idea & Vision

### Inspiration Behind the Project

The idea was born from a simple observation: **every tiffin vendor in India already uses WhatsApp to manage orders.** But it's chaotic — scattered messages, forgotten orders, mental-math billing, and zero data.

A pivotal moment came from Shark Tank feedback:

> *"Don't compete with WhatsApp. Integrate with it."*

This one sentence reshaped the entire strategy. Instead of forcing vendors and customers onto a new app (which fails 70% of the time due to app fatigue), TheLSC integrates *with* WhatsApp while adding the intelligence layer that WhatsApp lacks.

### Long-Term Vision

```
Phase 1 (Now):       WhatsApp-first ordering + Web dashboard for vendors
Phase 2 (50+ vendors): WhatsApp + Simple vendor PWA/app for analytics
Phase 3 (200+ vendors): Full hybrid — WhatsApp + Customer app + Vendor app + Marketplace
Phase 4 (Scale):      India's largest tiffin marketplace with AI-powered recommendations,
                       subscription management, and supply chain optimization
```

**The end game:** Become the **default digital infrastructure** for India's tiffin economy — like what Shopify did for e-commerce, but for daily meal subscriptions.

### Unique Value Proposition

| What We Do | How We're Different |
|---|---|
| **WhatsApp as the interface** | Customers order from a tool they already use daily — no app download |
| **Backend as the brain** | Our FastAPI backend handles order logic, billing, analytics invisibly |
| **Vendor analytics** | No other WhatsApp bot provides revenue trends, customer insights, and menu analysis |
| **Subscription model support** | Built for daily recurring orders, not one-time food delivery |
| **Pincode-based discovery** | Customers find vendors serving their exact area |
| **Dual-channel notifications** | Push notifications + WhatsApp + real-time SSE for instant updates |

---

## 🧠 How It Works (High-Level)

### Step-by-Step Workflow

```
┌──────────────────────────────────────────────────────────────────────┐
│                     TheLSC — How It Works                            │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  STEP 1: DISCOVER                                                    │
│  └─ Customer opens TheLSC (web or WhatsApp)                         │
│  └─ Enters pincode → sees available tiffin vendors nearby           │
│  └─ Browses vendor menus with prices and availability               │
│                                                                      │
│  STEP 2: ORDER                                                       │
│  └─ Selects items from the menu                                     │
│  └─ Chooses meal type (Lunch / Dinner)                              │
│  └─ Confirms delivery address                                       │
│  └─ Places order with one tap                                       │
│                                                                      │
│  STEP 3: VENDOR RECEIVES                                             │
│  └─ Vendor gets INSTANT notification (Push + WhatsApp + In-App)     │
│  └─ Sees order details: customer name, items, amount                │
│  └─ Taps [Accept] or [Reject] — customer is notified immediately    │
│                                                                      │
│  STEP 4: TRACK                                                       │
│  └─ Order status flows: Pending → Accepted → Preparing → Dispatched │
│  └─ Customer receives real-time status updates on WhatsApp          │
│  └─ Vendor updates status with simple button taps                   │
│                                                                      │
│  STEP 5: DELIVER & PAY                                               │
│  └─ Food is delivered                                                │
│  └─ Bill is auto-generated with UPI payment link                    │
│  └─ Monthly billing summary available for subscription customers     │
│                                                                      │
│  STEP 6: ANALYZE (Vendor)                                            │
│  └─ Revenue trends, popular items, customer patterns                │
│  └─ Order volume tracking over time                                 │
│  └─ Customer loyalty tiers and activity metrics                     │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### Customer Journey (Daily Flow)

```
7:00 AM   📱 Push notification: "Today's menu is ready!"
          ↓
7:01 AM   💬 Tap → Opens WhatsApp with pre-filled message
          ↓ Customer sends "show menu" → 24-hour FREE messaging window opens
7:01 AM   🤖 Bot responds with interactive menu (buttons + list)
          ↓
7:02 AM   👆 Customer taps "Order Dal Rice" → Confirm? [Yes] [No]
          ↓
7:02 AM   ✅ "Order placed! 🎉 Your vendor will confirm shortly."
          ↓
7:05 AM   📱 Vendor gets alert → Taps [Accept] on WhatsApp/Dashboard
          ↓
7:06 AM   💬 Customer gets: "Order confirmed! 🎉 Preparing now..."
          ↓
12:30 PM  🚗 Vendor marks dispatched → Customer: "Food on the way! 🛵"
          ↓
1:00 PM   ✅ Delivered! → Bill + UPI payment link sent (FREE within 24hrs)
```

### Vendor Journey (Daily Flow)

```
6:00 AM   👨‍🍳 Vendor sends "update menu" to bot (or uses web dashboard)
          ↓ Types: "Dal Rice 60 / Roti Sabzi 50 / Thali 90"
          ↓ Bot: "✅ Menu updated! 3 items."
          
8:00 AM   📱 System notifies all subscribed customers
          ↓
8:05 AM   🔔 Orders flow into ONE chat (or dashboard):
          ↓ "3 New Orders: #47 Priya-Thali ₹90, #48 Rahul-Dal Rice ₹60..."
          ↓ [✅ Accept All] [📋 View Each]
          
8:06 AM   👨‍🍳 Vendor taps [✅ Accept All] → All customers notified
          ↓
12:30 PM  🚗 Vendor taps [🚗 Dispatch All] → Delivery notifications sent
          ↓
9:00 PM   📊 Auto daily summary:
              "Orders: 23 | Revenue: ₹1,840 | Pending payments: ₹460"
              [View Full Analytics]
```

### Key Processes Explained Simply

| Process | What Happens |
|---|---|
| **Vendor Discovery** | Customer enters pincode → Backend searches for active vendors serving that area → Returns list with menus, cutoff times, and availability |
| **Order Placement** | Customer selects items → Backend validates availability and cutoff times → Creates order record → Notifies vendor via push + WhatsApp |
| **Status Management** | Vendor taps Accept/Reject/Dispatch/Deliver → Backend updates order status → Triggers notification cascade to customer |
| **Billing** | System tracks all delivered orders → Calculates monthly totals per vendor → Sends billing summary with payment links |
| **Real-Time Updates** | Server-Sent Events (SSE) + Redis Pub/Sub deliver instant status changes to connected clients without polling |

---

## 🏗️ System Architecture

### High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                      TheLSC — System Architecture                            │
│                                                                               │
│  FRONTEND (Vercel Edge — Global CDN)                                         │
│  ════════════════════════════════════                                         │
│  ┌───────────────────────────────────────────────┐                           │
│  │  Next.js 16 (App Router) + React 19            │                           │
│  │  • Progressive Web App (installable)           │                           │
│  │  • Tailwind CSS 4 + Shadcn UI + Framer Motion  │                           │
│  │  • Server-Sent Events for real-time updates    │                           │
│  │  • Clerk Authentication (client-side)          │                           │
│  │  • Optimistic UI patterns                      │                           │
│  │  • Offline queue for mutations                 │                           │
│  └───────────────────────┬───────────────────────┘                           │
│                          │                                                    │
│                    REST API calls                                             │
│                    (HTTPS + JWT)                                              │
│                          │                                                    │
│  BACKEND (Azure App Service — Central India)                                 │
│  ═══════════════════════════════════════════                                  │
│  ┌───────────────────────┴───────────────────────┐                           │
│  │          FastAPI (Python 3.11, Async)           │                           │
│  │  ┌─────────────────────────────────────────┐   │                           │
│  │  │  MODULES (Domain-Driven Design)          │   │                           │
│  │  │  ├── auth/      → JWT + Clerk sync       │   │                           │
│  │  │  ├── customer/  → Discovery, orders      │   │                           │
│  │  │  ├── vendor/    → Menu, orders, analytics│   │                           │
│  │  │  ├── notifications/ → Push, email, SSE   │   │                           │
│  │  │  ├── realtime/  → SSE + Redis Pub/Sub    │   │                           │
│  │  │  └── users/     → Profile management     │   │                           │
│  │  └─────────────────────────────────────────┘   │                           │
│  │  ┌─────────────────────────────────────────┐   │                           │
│  │  │  CORE                                    │   │                           │
│  │  │  ├── server.py      → App initialization │   │                           │
│  │  │  ├── database.py    → Async DB engine    │   │                           │
│  │  │  ├── middleware.py  → Timing + Security  │   │                           │
│  │  │  └── cache.py       → In-memory TTL cache│   │                           │
│  │  └─────────────────────────────────────────┘   │                           │
│  └───────────────────────┬───────────────────────┘                           │
│                          │                                                    │
│              ┌───────────┼───────────┐                                       │
│              ▼           ▼           ▼                                        │
│  ┌──────────────┐ ┌──────────┐ ┌──────────┐                                 │
│  │  PostgreSQL   │ │  Redis   │ │  Clerk   │                                 │
│  │  (Neon.tech)  │ │(Upstash) │ │  (Auth)  │                                 │
│  │  AWS Mumbai   │ │ Pub/Sub  │ │ JWT+JWKS │                                 │
│  │  11 tables    │ │ + Cache  │ │ Social   │                                 │
│  └──────────────┘ └──────────┘ └──────────┘                                 │
│                                                                               │
│  EXTERNAL SERVICES                                                           │
│  ═════════════════                                                           │
│  ┌──────────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                    │
│  │ Sentry       │ │ Firebase │ │ Resend   │ │ Vercel   │                    │
│  │ Error Track  │ │ FCM Push │ │ Email    │ │Analytics │                    │
│  └──────────────┘ └──────────┘ └──────────┘ └──────────┘                    │
│                                                                               │
│  FUTURE: WhatsApp Integration (Meta Cloud API)                               │
│  ═════════════════════════════════════════════                                │
│  ┌──────────────────────────────────────────────────────┐                    │
│  │  Customer WhatsApp ←→ Meta API ←→ TheLSC Backend     │                    │
│  │  Vendor WhatsApp   ←→ Meta API ←→ TheLSC Backend     │                    │
│  │  Razorpay UPI Payment Gateway integration            │                    │
│  └──────────────────────────────────────────────────────┘                    │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

```mermaid
sequenceDiagram
    participant C as Customer (Browser/PWA)
    participant V as Vercel (Frontend)
    participant CK as Clerk (Auth)
    participant B as FastAPI Backend
    participant DB as PostgreSQL
    participant R as Redis
    participant VD as Vendor (Dashboard)

    Note over C,VD: AUTHENTICATION FLOW
    C->>CK: Sign in (Email/Google/Phone)
    CK->>C: JWT Token
    C->>B: POST /auth/sync (JWT + user info)
    B->>DB: Create/update user record
    B->>C: User profile + role

    Note over C,VD: ORDER FLOW
    C->>B: GET /customer/vendors?area=411001
    B->>DB: Query active vendors by pincode
    B->>C: Vendor list + menus + availability

    C->>B: POST /customer/orders (items, vendor_id, meal_type)
    B->>DB: Create order (status: pending)
    B->>R: Publish "new_order" event
    R->>VD: SSE notification (real-time)
    B->>VD: Push notification (FCM/Web Push)

    VD->>B: PUT /vendor/orders/{id}/status {"status": "accepted"}
    B->>DB: Update order status
    B->>R: Publish "order_updated" event
    R->>C: SSE notification (real-time)
    B->>C: Push notification + WhatsApp message
```

### API Interaction Map

| From → To | Protocol | Purpose |
|---|---|---|
| Frontend → Backend | REST API (HTTPS) | All CRUD operations, authentication |
| Frontend → Clerk | Clerk SDK (HTTPS) | JWT token management, social login |
| Backend → PostgreSQL | asyncpg (TCP) | Data persistence, queries |
| Backend → Redis | redis-py (TCP) | Pub/Sub events, caching |
| Backend → Clerk JWKS | HTTPS | JWT token verification |
| Backend → Firebase | HTTPS (FCM API) | Mobile push notifications |
| Backend → Resend | HTTPS | Transactional emails |
| Backend → Sentry | HTTPS | Error tracking, performance monitoring |
| Backend → Frontend | SSE (HTTP streaming) | Real-time order status updates |

---

## 🛠️ Tech Stack

### Frontend

| Technology | Version | Why We Use It |
|---|---|---|
| **Next.js** | 16.1.1 | App Router with React Server Components, edge deployment on Vercel, built-in image optimization, SEO-friendly SSR/SSG, and the React Compiler for automatic performance optimization |
| **React** | 19.2.3 | Latest React with concurrent features, automatic batching, and the React Compiler for memoization-free performance |
| **TypeScript** | 5.x | Type safety across the entire frontend codebase — catches bugs at compile time, improves DX with auto-complete |
| **Tailwind CSS** | 4.x | Utility-first CSS framework for rapid, consistent UI development. v4 brings CSS-first configuration and smaller bundles |
| **Shadcn UI (Radix)** | Latest | Headless, accessible UI primitives (Dialogs, Dropdowns, Tabs, etc.) — premium look without fighting defaults |
| **Framer Motion** | 12.x | Declarative animations and micro-interactions for a polished, premium feel |
| **Recharts** | 2.15.x | Vendor analytics charts (revenue trends, order distributions) — React-native charting library |
| **Clerk** | 6.36.x | Enterprise-grade authentication with social login (Google, GitHub), magic links, and session management |
| **Zod** | 4.x | Runtime schema validation for form inputs and API responses — type-safe at the boundary |
| **Axios** | 1.13.x | HTTP client with interceptors for adding auth tokens, error handling, and request retry |
| **Firebase** | 12.x | Firebase Cloud Messaging (FCM) for push notifications on mobile/desktop |
| **next-intl** | 4.5.x | Internationalization support — currently English, structured for multi-language expansion |
| **Sonner** | 2.x | Toast notification library — success, error, and loading states with beautiful UI |
| **Vercel Analytics** | 1.6.x | Real User Monitoring — Core Web Vitals, page views, and Real Experience Score |

### Backend

| Technology | Version | Why We Use It |
|---|---|---|
| **FastAPI** | 0.128.0 | High-performance async Python framework with automatic OpenAPI docs, Pydantic validation, and dependency injection — perfect for an API-first architecture |
| **Python** | 3.11+ | Mature async support with `asyncio`, excellent library ecosystem, and familiar to most developers |
| **SQLAlchemy** | 2.0.45 | Industry-standard ORM with async support (2.0 style). Declarative models, relationship loading, and database-agnostic queries |
| **asyncpg** | 0.31.0 | The fastest PostgreSQL driver for Python — up to 3x faster than psycopg2 for async workloads |
| **Pydantic** | 2.12.5 | Data validation and serialization — enforces strict API contracts between frontend and backend |
| **Redis** | 5.0+ | In-memory data store for real-time Pub/Sub (order status events), response caching, and rate limiting |
| **PyJWT** | 2.10.1 | JWT token creation and verification for authentication — integrates with Clerk's JWKS endpoint |
| **Resend** | 2.19.0 | Modern email API for transactional emails (password reset, order confirmations) |
| **pywebpush** | 2.1.2 | Web Push notifications (VAPID protocol) for browser-based push alerts |
| **Sentry SDK** | 2.0+ | Error tracking and performance monitoring in production — 10% trace sampling, automatic exception capture |
| **Uvicorn** | 0.40.0 | ASGI server — runs FastAPI with high concurrency and low overhead |

### Database

| Technology | Provider | Why We Use It |
|---|---|---|
| **PostgreSQL** | Neon.tech (AWS Mumbai) | Production database — relational, ACID-compliant, supports complex queries. Neon provides serverless scaling, point-in-time recovery, and free tier with backups. Mumbai region ensures <10ms latency to the backend. |
| **SQLite** | Local | Development database — zero-config, file-based, perfect for local testing. The codebase auto-detects and adapts (UUID handling, array types). |

### APIs & Integrations

| Integration | Purpose | Why This Provider |
|---|---|---|
| **Clerk** | Authentication (sign-up, sign-in, social login, session management) | Enterprise-grade auth with zero backend complexity. Supports Google/GitHub/Email+Password. Handles JWKS rotation, token refresh, and multi-device sessions. |
| **Meta WhatsApp Cloud API** | Customer/vendor communication (planned) | 500M+ users in India already on WhatsApp. Free service messages within 24-hour window. No BSP fees. |
| **Razorpay** | Payment processing (planned) | Best UPI integration in India. Payment Links API for WhatsApp-friendly payments. Webhook-based verification. |
| **Firebase Cloud Messaging** | Mobile push notifications | Free, reliable push delivery to Android/iOS. Supports topic-based broadcasting. |
| **Resend** | Transactional email | Modern API, excellent deliverability, generous free tier. |
| **Sentry** | Error tracking & performance | Free tier (5K events/month). Native FastAPI integration. |

### Tools & Platforms

| Tool | Purpose |
|---|---|
| **Vercel** | Frontend hosting (CDN, edge deployment, auto-deploy on push) |
| **Azure App Service (B1)** | Backend hosting (always-on, no cold starts, Linux) |
| **Neon.tech** | Managed PostgreSQL (serverless, auto-scaling, free backups) |
| **Upstash** | Managed Redis (serverless, pay-per-request, free tier) |
| **GitHub Actions** | CI/CD pipeline (lint, test, deploy, automated backups) |
| **GitHub** | Source control, issue tracking, Pull Requests |
| **Checkly** | Uptime monitoring (5 free checks) |

---

## 📂 Project Structure

```
TheLSC_Final/
├── backend/                          # FastAPI Backend (Python)
│   ├── app/
│   │   └── main.py                   # Entry point (re-exports from src/core/server)
│   ├── src/
│   │   ├── __init__.py
│   │   ├── core/                     # Framework-level code
│   │   │   ├── server.py             # FastAPI app initialization, middleware, routes
│   │   │   ├── database.py           # Async SQLAlchemy engine, session factory
│   │   │   ├── middleware.py         # Timing + Security headers middleware
│   │   │   ├── cache.py             # In-memory TTL cache (vendor lists, etc.)
│   │   │   ├── config.py            # App configuration constants
│   │   │   └── audit_logger.py      # Audit logging for sensitive operations
│   │   ├── modules/                  # Feature modules (Domain-Driven Design)
│   │   │   ├── auth/                 # Authentication & authorization
│   │   │   │   ├── router.py         #   Auth endpoints (register, login, sync)
│   │   │   │   ├── dependencies.py   #   JWT verification, Clerk integration
│   │   │   │   └── password.py       #   Password hashing (bcrypt)
│   │   │   ├── customer/             # Customer-facing features
│   │   │   │   ├── router.py         #   Customer route aggregator
│   │   │   │   ├── dependencies.py   #   Customer-specific auth checks
│   │   │   │   └── api/              #   Vendor discovery, ordering, billing
│   │   │   ├── vendor/               # Vendor-facing features
│   │   │   │   ├── router.py         #   Vendor route aggregator
│   │   │   │   ├── dependencies.py   #   Vendor-specific auth checks
│   │   │   │   └── api/              #   Menu mgmt, order mgmt, analytics
│   │   │   ├── notifications/        # Notification system
│   │   │   │   ├── api/              #   Notification + Push endpoints
│   │   │   │   ├── services/         #   Push delivery, scheduling engine
│   │   │   │   └── types.py          #   Notification type definitions
│   │   │   ├── realtime/             # Real-time features
│   │   │   │   ├── router.py         #   SSE streaming endpoints
│   │   │   │   └── services/         #   Redis Pub/Sub management
│   │   │   └── users/                # User profile management
│   │   │       └── router.py         #   User CRUD, Clerk sync
│   │   └── shared/                   # Shared across all modules
│   │       ├── models.py             # SQLAlchemy ORM models (11 tables)
│   │       ├── schemas.py            # Pydantic request/response schemas
│   │       ├── timezone.py           # IST timezone utility
│   │       └── utils/                # Shared helpers
│   ├── db/
│   │   └── migrations/raw/           # SQL migration scripts
│   ├── tests/
│   │   └── integration/              # Integration test suite
│   ├── scripts/                      # Utility scripts
│   ├── requirements.txt              # Python dependencies (pinned)
│   ├── .env.example                  # Environment variable template
│   └── pyrightconfig.json            # Type checking config
│
├── frontend/                         # Next.js Frontend (TypeScript)
│   ├── app/                          # Next.js App Router
│   │   ├── page.tsx                  # Landing page (hero, features, CTA)
│   │   ├── layout.tsx                # Root layout (fonts, providers, metadata)
│   │   ├── globals.css               # Global styles + design tokens
│   │   ├── manifest.ts              # PWA manifest configuration
│   │   ├── robots.ts                # SEO robots.txt
│   │   ├── sitemap.ts               # SEO sitemap
│   │   ├── customer/                 # Customer pages
│   │   │   ├── page.tsx              #   Customer home (vendor discovery)
│   │   │   ├── order/                #   Order placement flow
│   │   │   ├── orders/               #   Order history & tracking
│   │   │   ├── billing/              #   Monthly billing summary
│   │   │   └── components/           #   Customer-specific components
│   │   ├── vendor/                   # Vendor pages
│   │   │   ├── page.tsx              #   Vendor dashboard (order queue)
│   │   │   ├── login/                #   Vendor authentication
│   │   │   └── components/           #   Vendor-specific components
│   │   ├── dashboard/                # Analytics dashboard
│   │   ├── profile/                  # User profile management
│   │   ├── login/                    # Auth pages
│   │   ├── register/                 # Registration flow
│   │   ├── forgot-password/          # Password reset
│   │   ├── reset-password/           # Password reset confirmation
│   │   ├── sso-callback/            # OAuth callback handler
│   │   ├── sign-out/                # Sign-out page
│   │   ├── offline/                  # Offline fallback page (PWA)
│   │   ├── _components/             # App-level shared components
│   │   └── favicon/                 # Favicon variations
│   ├── components/                   # Reusable UI components
│   │   ├── ui/                       #   Shadcn UI primitives
│   │   ├── auth/                     #   Auth-related components
│   │   ├── Header1.tsx              #   Main navigation header
│   │   ├── Footer1.tsx              #   Site footer
│   │   ├── Layout.tsx               #   Page layout wrapper
│   │   ├── BentoGrid.tsx            #   Feature showcase grid
│   │   ├── NotificationBell.tsx     #   Real-time notification bell
│   │   ├── NotificationSettings.tsx #   Notification preferences UI
│   │   └── ...                       #   Other shared components
│   ├── contexts/                     # React Context providers
│   │   ├── AuthContext.tsx           #   Authentication state
│   │   ├── CartContext.tsx           #   Shopping cart state
│   │   ├── NotificationContext.tsx   #   Notification state + SSE
│   │   ├── LocaleContext.tsx         #   Language/locale state
│   │   └── ThemeContext.tsx          #   Dark/Light theme state
│   ├── hooks/                        # Custom React hooks
│   │   ├── useDataCache.ts          #   Smart data caching hook
│   │   └── use-mobile.ts            #   Mobile viewport detection
│   ├── lib/                          # Utility libraries
│   │   ├── api.ts                   #   API client configuration
│   │   ├── schemas.ts               #   Zod validation schemas
│   │   ├── firebase.ts              #   Firebase/FCM initialization
│   │   ├── push-notifications.ts    #   Push notification management
│   │   ├── realtime.ts              #   SSE connection management
│   │   ├── offline-queue.ts         #   Offline mutation queue
│   │   ├── dateUtils.ts             #   Date formatting utilities
│   │   ├── types.ts                 #   TypeScript type definitions
│   │   └── validation/              #   Form validation utilities
│   ├── src/                          # Feature-specific code
│   │   ├── features/                #   Feature modules
│   │   ├── lib/                     #   Core libraries (API client)
│   │   └── types/                   #   TypeScript types
│   ├── messages/                     # i18n translation files
│   ├── public/                       # Static assets
│   ├── package.json                  # Node.js dependencies
│   ├── next.config.ts               # Next.js configuration
│   ├── tsconfig.json                # TypeScript configuration
│   └── env.example                  # Environment variable template
│
├── .github/
│   └── workflows/                    # CI/CD pipelines
│       └── deploy.yml               #   Lint, test, deploy pipeline
│
├── devdocs/                          # Developer documentation
│
├── README.md                         # Quick-start guide
├── CONTRIBUTING.md                   # Contribution guidelines
├── ACTION_PLAN.md                    # Performance optimization roadmap
├── PROGRESS.md                       # Implementation progress tracker
├── LAUNCH_CHECKLIST.md              # Pre-launch testing checklist
├── MIGRATION_GUIDE.md               # Infrastructure migration guide
├── WHATSAPP_MASTER_STRATEGY.md      # WhatsApp-first pivot strategy
├── whatsapp_pivot_strategy.md       # WhatsApp pivot analysis
├── systems-engineering.md           # Architectural principles reference
├── TheLSC_Project_Overview.md       # Executive project overview
└── .gitignore                       # Git ignore rules
```

### Key Files Explained

| File | What It Does |
|---|---|
| `backend/src/core/server.py` | **The heart of the backend.** Initializes FastAPI, registers all middleware (CORS, timing, security), mounts all API routers under both legacy (`/`) and versioned (`/api/v1/`) prefixes, sets up Sentry, and manages startup/shutdown lifecycle. |
| `backend/src/shared/models.py` | **Database schema as code.** Defines all 11 SQLAlchemy ORM models (User, Vendor, MenuItem, Order, etc.) with relationships, indexes, and constraints. Auto-adapts between PostgreSQL and SQLite. |
| `backend/src/shared/schemas.py` | **API contract definitions.** 50+ Pydantic models defining every request/response shape — ensures frontend and backend always agree on data formats. |
| `frontend/app/layout.tsx` | **Root layout.** Wraps the entire app with providers (Auth, Theme, Notifications, Cart), loads fonts, sets metadata, and registers the service worker for PWA. |
| `frontend/contexts/NotificationContext.tsx` | **Real-time notifications engine.** Manages SSE connections, notification state, unread counts, and polling fallback — the backbone of instant updates. |

---

## 🔐 Authentication & Security

### Authentication Architecture

TheLSC uses a **dual-authentication system** that supports both enterprise-grade Clerk authentication (primary) and legacy JWT authentication (backward compatibility):

```
┌──────────────────────────────────────────────────┐
│              Authentication Flow                   │
├──────────────────────────────────────────────────┤
│                                                    │
│  PRIMARY: Clerk Authentication                     │
│  ──────────────────────────────                    │
│  1. User signs in via Clerk (Email/Google/GitHub)  │
│  2. Clerk issues JWT with user claims              │
│  3. Frontend sends JWT in Authorization header     │
│  4. Backend verifies JWT using Clerk's JWKS        │
│  5. Backend syncs user to local DB (POST /auth/sync)│
│  6. All subsequent requests use the JWT            │
│                                                    │
│  LEGACY: Password-Based Auth                       │
│  ──────────────────────────────                    │
│  1. User registers with email + password           │
│  2. Password hashed with bcrypt (passlib)          │
│  3. Backend issues self-signed JWT                 │
│  4. Token includes user_id, role, expiry           │
│                                                    │
│  ROLE-BASED ACCESS                                 │
│  ──────────────────                                │
│  • "customer" → Can discover vendors, place orders │
│  • "vendor"   → Can manage menu, accept orders     │
│  • Route guards enforce role on every endpoint     │
│                                                    │
└──────────────────────────────────────────────────┘
```

### Security Measures

| Layer | Implementation | Details |
|---|---|---|
| **HTTPS Everywhere** | Vercel + Azure enforce TLS | All data encrypted in transit |
| **JWT Verification** | Clerk JWKS endpoint | Tokens verified against Clerk's rotating public keys — not a static secret |
| **CORS Policy** | Strict origin whitelist | Only `thelsc.in`, `www.thelsc.in`, and `localhost` allowed. Auto-expands www/non-www variants. Wildcard (`*`) only in development. |
| **Security Headers** | Custom middleware | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection`, HSTS in production |
| **Input Validation** | Pydantic (backend) + Zod (frontend) | Every request body and query param is validated before processing |
| **Output Sanitization** | Pydantic response models | Database entities are never returned directly — only whitelisted fields via response schemas |
| **Row-Level Security** | PostgreSQL RLS | All 11 tables have RLS enabled with restrictive policies (`USING(false)` for writes) |
| **Password Hashing** | bcrypt via passlib | Legacy passwords hashed with industry-standard bcrypt (12 rounds) |
| **Rate Limiting** | Planned (Redis-based) | Fail-open strategy — serves users if Redis is down, blocks abusers when available |
| **Error Masking** | Production exception handler | Internal errors return generic message + request ID. Full tracebacks only in development. |
| **Sentry Integration** | Error tracking | Unhandled exceptions automatically reported. PII (emails, IPs) excluded. |
| **Secrets Management** | Environment variables | All secrets (DB URLs, API keys, JWT secrets) stored in environment, never in code |

### Data Protection

- **Database:** PostgreSQL with RLS — even if someone gets DB credentials, queries are restricted by policy
- **Backups:** Automated weekly backups via GitHub Actions, stored as encrypted artifacts
- **PII Handling:** Sentry configured with `send_default_pii=False` — no user data leaves the system
- **Token Timeout:** JWT tokens have a configurable expiry (default: 2 seconds for Clerk token retrieval, preventing hung requests)

---

## 🔄 Core Features

### 1. Vendor Discovery (Customer)

**What it does:** Allows customers to find tiffin vendors serving their exact area by searching with a pincode.

**How it works internally:**
- Customer enters a 6-digit Indian pincode on the home page
- Frontend calls `GET /customer/vendors?area={pincode}`
- Backend queries the `vendors` table where `service_areas` contains the pincode AND `is_active = true`
- For each vendor, it also fetches today's and tomorrow's meal availability from `vendor_availability`
- Results are cached in-memory for 5 minutes (TTL cache) to reduce DB load
- Response includes business name, address, cutoff times, and availability status
- Cache-Control headers enable edge caching on Vercel CDN (`s-maxage=300, stale-while-revalidate=600`)

### 2. Menu Browsing & Cart (Customer)

**What it does:** Customers browse a vendor's daily menu, add items to cart, and manage quantities.

**How it works internally:**
- Menu items are fetched from `menu_items` table filtered by `vendor_id` and `is_available = true`
- Cart state is managed client-side via React Context (`CartContext.tsx`)
- Cart persists across page navigations within the session
- Price calculations happen in real-time as items are added/removed
- Zod validates the cart shape before proceeding to checkout

### 3. Order Placement (Customer)

**What it does:** Customers confirm their cart and place an order with meal type and delivery address.

**How it works internally:**
- Frontend sends `POST /customer/orders` with vendor_id, meal_type (lunch/dinner), items array, and delivery address
- Backend validates: Is the vendor active? Is the meal type within the cutoff time? Are all menu items valid and available?
- Creates an `Order` record (status: `pending`) and associated `OrderItem` records
- Total amount is calculated server-side (sum of `price_at_time × quantity`) — prevents price manipulation
- Triggers notification cascade: In-app notification (DB) → Push notification (FCM/web push) → Real-time event (Redis Pub/Sub → SSE)
- Returns the created order with all details

### 4. Order Management (Vendor)

**What it does:** Vendors see incoming orders and manage their lifecycle with one-tap actions.

**How it works internally:**
- Vendor dashboard polls `GET /vendor/orders?status=pending` (with SSE for real-time updates)
- Each order shows customer name, items, amount, and meal type
- **Accept:** `PUT /vendor/orders/{id}/status` → status: `accepted` → customer notified
- **Reject:** Status set to `cancelled_by_vendor` → requires `cancellation_reason` (validated by Pydantic)
- **Dispatch:** Status set to `dispatched` → customer notified "Food on the way!"
- **Deliver:** Status set to `delivered` → triggers billing calculation
- **Bulk Actions:** "Accept All" and "Deliver All" process multiple orders in a single API call
- **Optimistic UI:** Status changes are reflected instantly in the UI; if the API call fails, the change is reverted with an error toast

### 5. Real-Time Notifications

**What it does:** Both customers and vendors receive instant updates about order status changes.

**How it works internally:**
- **Server-Sent Events (SSE):** The frontend opens a persistent HTTP connection to `GET /realtime/events`
- **Redis Pub/Sub:** When an order status changes, the backend publishes an event to a Redis channel
- The SSE endpoint listens to Redis and streams events to connected clients in real-time
- **Push Notifications:** Simultaneously, a web push notification (VAPID) is sent via `pywebpush`
- **Firebase FCM:** For mobile devices, push is sent via Firebase Cloud Messaging
- **Notification Bell:** In-app UI component (`NotificationBell.tsx`) shows unread count badge and notification dropdown
- **Notification Preferences:** Users can toggle push/in-app notifications per notification type
- **Smart Polling:** Frontend only polls for unread count when SSE is disconnected — saves ~80% API calls

### 6. Vendor Analytics Dashboard

**What it does:** Provides vendors with business intelligence — revenue trends, order patterns, and customer insights.

**How it works internally:**
- `GET /vendor/analytics` aggregates data from `orders` table using SQL window functions
- **KPI Stats:** Total revenue, total orders, average order value, cancellation rate, month-over-month growth
- **Revenue Trend:** Daily revenue data points for charting (powered by Recharts)
- **Order Distribution:** Breakdown by status (pending/accepted/delivered/cancelled) and meal type (lunch/dinner)
- **Customer Insights:** Top customers by spend, loyalty tiers, days since last order
- **Menu Matrix:** Which items sell most, revenue per item, popularity quadrants

### 7. Vendor Availability Calendar

**What it does:** Vendors can mark themselves as available/unavailable for specific meals on specific dates.

**How it works internally:**
- `vendor_availability` table stores per-date, per-meal availability (lunch_available, dinner_available)
- When a vendor marks themselves unavailable, the system:
  1. Updates the availability record
  2. Finds all affected pending orders
  3. Cancels them with reason "Vendor unavailable"
  4. Sends notifications to affected customers
- Customers see real-time availability when discovering vendors

### 8. Billing & Payment Tracking

**What it does:** Tracks monthly billing per customer-vendor pair and provides billing summaries.

**How it works internally:**
- `GET /customer/billing` aggregates delivered orders by vendor for the current month
- Groups orders by vendor with subtotals
- Returns total due, order count, and per-vendor breakdown
- Vendor side: `GET /vendor/billing` shows revenue collected, pending amounts, and customer directory
- Payment integration (Razorpay UPI) is planned for WhatsApp-based payment links

### 9. Progressive Web App (PWA)

**What it does:** Makes the website installable on phones like a native app — with offline support.

**How it works internally:**
- `app/manifest.ts` defines the PWA manifest (name, icons, theme colors, start URL)
- Custom service worker (manually registered, not using next-pwa) handles:
  - Offline page fallback
  - Asset caching for faster loads
  - Background sync for queued mutations
- `offline-queue.ts` queues failed mutations when offline and replays them on reconnection
- Offline banner appears/disappears automatically based on network status

### 10. Scheduled Notifications (Vendor)

**What it does:** Vendors can schedule promotional messages to their customer base.

**How it works internally:**
- `scheduled_notifications` table stores notification content, target audience, and scheduled time
- Background scheduler runs every minute, checking for pending notifications
- Supports audience targeting: all customers, active customers, new customers, specific IDs
- A/B testing support with variant names and group IDs
- Tracks delivery metrics: sent_count, delivered_count, clicked_count, dismissed_count

---

## ⚙️ Setup & Installation

### Prerequisites

| Requirement | Version | Check Command |
|---|---|---|
| **Node.js** | 20+ | `node --version` |
| **Python** | 3.11+ | `python --version` |
| **Git** | Latest | `git --version` |
| **PostgreSQL** | 14+ (production) | `psql --version` |

### Step 1: Clone the Repository

```bash
git clone https://github.com/23139manishdivate/thelsc-mvp.git
cd thelsc-mvp
```

### Step 2: Backend Setup

```bash
# Navigate to backend
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### Step 3: Backend Environment Variables

Create `backend/.env` from the example:

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Database (use SQLite for development)
DATABASE_URL=sqlite+aiosqlite:///./tiffin.db

# For production (PostgreSQL):
# DATABASE_URL=postgresql+asyncpg://user:password@host:5432/tiffin_db

# JWT Secret (change in production!)
JWT_SECRET=your-secret-key-change-in-production

# Environment
ENVIRONMENT=development

# CORS (comma-separated origins)
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Clerk (optional — for Clerk auth)
CLERK_SECRET_KEY=sk_test_xxxxx
CLERK_JWKS_URL=https://your-clerk-instance.clerk.accounts.dev/.well-known/jwks.json

# Email (optional)
RESEND_API_KEY=re_xxxxx

# Push Notifications (optional)
VAPID_PRIVATE_KEY=xxxxx
VAPID_PUBLIC_KEY=xxxxx
VAPID_ADMIN_EMAIL=admin@thelsc.in

# Sentry (optional)
SENTRY_DSN=https://xxxxx@sentry.io/xxxxx

# Redis (optional — for real-time features)
REDIS_URL=redis://localhost:6379
```

### Step 4: Run the Backend

```bash
# From the backend directory with venv activated
uvicorn src.core.server:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at:
- **API:** `http://localhost:8000`
- **Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **Health Check:** `http://localhost:8000/health`

### Step 5: Frontend Setup

```bash
# Navigate to frontend (from project root)
cd frontend

# Install dependencies
npm install
```

### Step 6: Frontend Environment Variables

Create `frontend/.env.local` from the example:

```bash
cp env.example .env.local
```

Edit `.env.local`:

```env
# Backend API URL
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000

# Clerk (required for authentication)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_xxxxx
CLERK_SECRET_KEY=sk_test_xxxxx

# Push Notifications VAPID key
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-vapid-public-key
```

### Step 7: Run the Frontend

```bash
npm run dev
```

The app will be available at `http://localhost:3000`

### Step 8: Verify Everything Works

1. Open `http://localhost:8000/health` — should return `{"status": "healthy"}`
2. Open `http://localhost:8000/docs` — should show Swagger API documentation
3. Open `http://localhost:3000` — should show the TheLSC landing page
4. Try signing up as a customer and a vendor

---

## 📡 API Documentation

All API endpoints are available under both legacy routes and versioned routes (`/api/v1/`). **Mobile apps should always use `/api/v1/` endpoints.**

### Health & System

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Basic health check |
| `GET` | `/health/deep` | Deep health check (DB connectivity + latency) |
| `GET` | `/ping` | Simple ping/pong response |

### Authentication (`/auth`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/auth/register` | Register new user (legacy) | No |
| `POST` | `/auth/login` | Login with email/password (legacy) | No |
| `POST` | `/auth/sync` | Sync Clerk user to local DB | Yes (Clerk JWT) |
| `GET` | `/auth/me` | Get current user profile | Yes |
| `POST` | `/auth/forgot-password` | Request password reset email | No |
| `POST` | `/auth/reset-password` | Reset password with token | No |

**Example — Register:**
```json
// POST /auth/register
{
  "name": "Manish Divate",
  "email": "manish@example.com",
  "phone": "+919876543210",
  "password": "securepassword123",
  "role": "customer"
}

// Response 200
{
  "access_token": "eyJhbGci...",
  "token_type": "bearer",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "manish@example.com",
    "name": "Manish Divate",
    "role": "customer"
  },
  "role": "customer"
}
```

### Customer Endpoints (`/customer`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/customer/vendors` | Discover vendors by area (pincode) | Yes |
| `GET` | `/customer/vendors/{id}/menu` | Get vendor's menu items | Yes |
| `POST` | `/customer/orders` | Place a new order | Yes |
| `GET` | `/customer/orders` | Get order history | Yes |
| `PUT` | `/customer/orders/{id}/cancel` | Cancel a pending order | Yes |
| `GET` | `/customer/billing` | Get monthly billing summary | Yes |
| `POST` | `/customer/profile` | Create customer profile | Yes |
| `PUT` | `/customer/profile` | Update customer profile | Yes |
| `POST` | `/customer/set-default-vendor` | Set default vendor | Yes |

**Example — Order Placement:**
```json
// POST /customer/orders
{
  "vendor_id": "550e8400-e29b-41d4-a716-446655440001",
  "meal_type": "lunch",
  "items": [
    { "menu_item_id": "550e8400-...-000010", "quantity": 2 },
    { "menu_item_id": "550e8400-...-000011", "quantity": 1 }
  ],
  "delivery_address": "Flat 302, Rose Apartments, Baner, Pune 411045"
}

// Response 200
{
  "id": "550e8400-...-001234",
  "vendor_id": "550e8400-...-000001",
  "vendor_name": "Ghar Ka Khana",
  "status": "pending",
  "total_amount": 180.00,
  "order_date": "2026-04-18T08:02:00+05:30",
  "meal_type": "lunch",
  "items": [
    { "id": "...", "menu_item_id": "...", "quantity": 2, "price_at_time": 60.00, "item_name": "Dal Rice" },
    { "id": "...", "menu_item_id": "...", "quantity": 1, "price_at_time": 60.00, "item_name": "Roti Sabzi" }
  ]
}
```

### Vendor Endpoints (`/vendor`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/vendor/profile` | Create vendor profile | Yes (vendor) |
| `PUT` | `/vendor/profile` | Update vendor profile | Yes (vendor) |
| `GET` | `/vendor/menu` | Get own menu items | Yes (vendor) |
| `POST` | `/vendor/menu` | Add menu item | Yes (vendor) |
| `PUT` | `/vendor/menu/{id}` | Update menu item | Yes (vendor) |
| `DELETE` | `/vendor/menu/{id}` | Delete menu item | Yes (vendor) |
| `GET` | `/vendor/orders` | Get orders (filterable by status, date) | Yes (vendor) |
| `PUT` | `/vendor/orders/{id}/status` | Update order status | Yes (vendor) |
| `PUT` | `/vendor/orders/bulk-status` | Bulk update order statuses | Yes (vendor) |
| `GET` | `/vendor/analytics` | Get dashboard analytics | Yes (vendor) |
| `GET` | `/vendor/billing` | Get revenue & billing data | Yes (vendor) |
| `GET` | `/vendor/customers` | Get customer directory | Yes (vendor) |
| `POST` | `/vendor/availability` | Set availability for dates | Yes (vendor) |
| `GET` | `/vendor/availability` | Get availability calendar | Yes (vendor) |

### Notifications (`/notifications`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/notifications` | Get user's notifications | Yes |
| `GET` | `/notifications/unread-count` | Get unread notification count | Yes |
| `PUT` | `/notifications/{id}/read` | Mark notification as read | Yes |
| `PUT` | `/notifications/mark-all-read` | Mark all as read | Yes |
| `GET` | `/notifications/preferences` | Get notification preferences | Yes |
| `PUT` | `/notifications/preferences` | Update notification preferences | Yes |

### Push Notifications (`/push`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/push/subscribe` | Register push subscription | Yes |
| `DELETE` | `/push/unsubscribe` | Remove push subscription | Yes |

### Real-Time (`/realtime`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/realtime/events` | SSE stream for real-time events | Yes |

---

## 🧪 Testing

### Testing Strategy

| Level | Tool | Coverage |
|---|---|---|
| **Unit Tests** | pytest + pytest-asyncio | Backend business logic, data validation |
| **Integration Tests** | pytest + httpx | API endpoint testing with test database |
| **Type Checking** | TypeScript (`tsc --noEmit`) | Frontend compile-time type safety |
| **Linting** | Ruff (backend), ESLint (frontend) | Code quality and style enforcement |
| **E2E Testing** | Manual checklist | Cross-platform functional testing (see LAUNCH_CHECKLIST.md) |

### Running Tests

```bash
# Backend tests
cd backend
source venv/bin/activate
python -m pytest tests/ -v --tb=short

# Backend with coverage
python -m pytest --cov=src --cov-report=html tests/

# Frontend type checking
cd frontend
npx tsc --noEmit

# Frontend linting
npm run lint
```

### E2E Testing Areas

The project has a comprehensive manual testing checklist (documented in `LAUNCH_CHECKLIST.md`) covering:

- Authentication flows (sign-in, sign-out, session persistence)
- Vendor discovery (search, empty states, vendor details)
- Cart & checkout (add/remove items, cutoff validation)
- Cross-platform order sync (mobile ↔ web)
- Billing accuracy
- Menu management (CRUD operations)
- Offline behavior (banner, stale data, mutation queue)
- Push notifications (permission, delivery, background)
- Skeleton loading states
- Toast notifications (success/error)

---

## 🚀 Deployment

### Current Deployment Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    DEPLOYMENT TOPOLOGY                        │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  Frontend:  Vercel (Global CDN, auto-deploy on push to main) │
│  Domain:    www.thelsc.in (primary), thelsc.in (redirects)   │
│  SSL:       Automatic via Vercel                             │
│                                                               │
│  Backend:   Azure App Service (B1, Linux, Central India)     │
│  Domain:    thelsc-backend-api.azurewebsites.net             │
│  Runtime:   Python 3.11, Uvicorn                             │
│  Always-On: Yes (no cold starts)                             │
│                                                               │
│  Database:  Neon.tech (PostgreSQL, AWS Mumbai ap-south-1)    │
│  Latency:   <10ms to backend                                 │
│  Backups:   Point-in-time recovery + GitHub Actions weekly   │
│                                                               │
│  Redis:     Upstash (Serverless, free tier)                  │
│  Cache:     10K commands/day                                 │
│                                                               │
│  Auth:      Clerk (cloud-hosted, US)                         │
│  Errors:    Sentry (cloud-hosted)                            │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### Deployment Process

**Frontend (Automatic):**
1. Push code to `main` branch on GitHub
2. Vercel automatically detects the push and builds the Next.js app
3. Build is deployed to Vercel's global CDN edge network
4. Zero downtime — new version replaces old atomically

**Backend (Via GitHub Actions):**
1. Push triggers the CI/CD pipeline (`.github/workflows/deploy.yml`)
2. Pipeline runs: linting (Ruff) → tests (pytest) → deploy
3. On success, deploys to Azure App Service using publish profile
4. Azure rebuilds dependencies and restarts the app
5. Health check endpoint verifies successful deployment

### Environment Variables (Production)

**Backend (Azure App Service > Configuration):**

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Neon.tech) |
| `ENVIRONMENT` | `production` |
| `ALLOWED_ORIGINS` | `https://www.thelsc.in,https://thelsc.in` |
| `CLERK_SECRET_KEY` | Clerk authentication secret |
| `CLERK_JWKS_URL` | Clerk JWKS endpoint for JWT verification |
| `REDIS_URL` | Upstash Redis connection string |
| `SENTRY_DSN` | Sentry error tracking DSN |
| `RESEND_API_KEY` | Resend email service key |
| `VAPID_PRIVATE_KEY` | Web push VAPID private key |
| `VAPID_PUBLIC_KEY` | Web push VAPID public key |
| `VAPID_ADMIN_EMAIL` | Admin email for VAPID |

**Frontend (Vercel > Environment Variables):**

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk frontend key |
| `CLERK_SECRET_KEY` | Clerk server-side key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | VAPID public key for push subscriptions |

---

## 💰 Business Model

### Revenue Strategy

TheLSC operates on a **B2B SaaS + Marketplace** hybrid model:

### Phase 1: Vendor Subscription (Current Focus)

| Plan | Monthly Fee | What's Included |
|---|---|---|
| **Free (Starter)** | ₹0 | Up to 20 customers, basic order management, WhatsApp ordering |
| **Growth** | ₹299/month | Unlimited customers, analytics dashboard, scheduled notifications, priority support |
| **Pro** | ₹599/month | Everything in Growth + customer insights, menu matrix analysis, payment integration, custom branding |

**Why this works:** Vendors currently pay ₹0 for managing orders (WhatsApp is free). Once TheLSC saves them 2+ hours/day on billing and order management, ₹299/month is a trivial cost.

### Phase 2: Transaction Commission (At Scale)

| Revenue Stream | Rate | When |
|---|---|---|
| **Per-order commission** | 2–3% per order | After reaching 200+ vendors with integrated payments |
| **Payment processing** | 0.5% convenience markup on UPI payments | When Razorpay integration goes live |
| **Premium placement** | ₹499–999/month | Vendors can "boost" their listing in customer search results |

### Phase 3: Platform Revenue (Long-Term)

| Revenue Stream | Model |
|---|---|
| **Data insights (anonymized)** | Sell market trends to FMCG/food brands (locality-level demand patterns) |
| **Advertising** | Targeted in-app/WhatsApp promotions for food brands |
| **Logistics optimization** | Delivery route optimization as a service for larger vendors |
| **White-label solution** | License the TheLSC platform to other cities/countries |

### Unit Economics (Projection at 500 Vendors)

| Metric | Value |
|---|---|
| **Average Revenue Per Vendor (ARPV)** | ₹350/month |
| **Monthly Recurring Revenue (MRR)** | ₹1,75,000 |
| **Infrastructure Costs** | ~₹15,000/month (Azure + Neon + Upstash + services) |
| **WhatsApp API Costs** | ~₹5,000/month (templates for inactive users) |
| **Gross Margin** | ~88% |
| **Break-even** | ~50 paid vendors |

### Why This Is Capital Efficient

| Competitive Metric | TheLSC | Typical Food-Tech Startup |
|---|---|---|
| Cost to launch | ₹50,000–1,00,000 | ₹10–50 lakhs |
| Time to market | 6–8 weeks | 4–6 months |
| Customer acquisition cost | ~₹10 (WhatsApp share link) | ₹30–80 (app install ads) |
| Annual burn rate | ₹2–3 lakhs | ₹20–50 lakhs |
| Break-even timeline | Month 4–6 | Month 18–24 |

---

## 📈 Future Scope

### Near-Term (Next 3 Months)

| Feature | Priority | Impact |
|---|---|---|
| **WhatsApp Cloud API Integration** | 🔴 Critical | Customer ordering and vendor notifications via WhatsApp — the core pivot |
| **Razorpay Payment Links** | 🔴 Critical | UPI payment collection via WhatsApp and web dashboard |
| **Vendor mobile app (PWA/React Native)** | 🟡 High | Better vendor experience for on-the-go order management |
| **Subscription/recurring orders** | 🟡 High | Weekly/monthly subscription meal plans with auto-ordering |
| **Multi-language support** | 🟡 High | Hindi, Marathi, and Kannada for wider vendor adoption |

### Medium-Term (3–12 Months)

| Feature | Description |
|---|---|
| **AI-powered menu suggestions** | Recommend menu items based on local demand patterns and seasonal ingredients |
| **Delivery tracking** | GPS-based live delivery tracking for dispatched orders |
| **Customer app** | Dedicated mobile app for customers (when 50+ vendors are onboarded) |
| **Vendor onboarding automation** | Self-service vendor sign-up with document verification |
| **Review & rating system** | Customer reviews for vendors with food quality scoring |
| **Multi-city expansion** | Launch in Mumbai, Bangalore, and Delhi NCR |

### Long-Term (12+ Months)

| Feature | Description |
|---|---|
| **Supply chain intelligence** | Predict demand, optimize procurement for vendors |
| **Franchise model** | City-level franchises operating on TheLSC platform |
| **Corporate tiffin programs** | B2B partnerships with offices for employee meal programs |
| **Kitchen-as-a-service** | Help aspiring food entrepreneurs launch tiffin services with TheLSC tooling |
| **API marketplace** | Open APIs for third-party integrations (POS systems, accounting software) |

### Scaling Plan

```
STAGE 1 (Now):        3-5 pilot vendors in Pune → validate product-market fit
STAGE 2 (Month 2-3):  20 vendors in one area → optimize operations
STAGE 3 (Month 4-6):  100+ vendors across Pune → build network effects
STAGE 4 (Month 6-12): Expand to Mumbai → prove multi-city model
STAGE 5 (Year 2):     1000+ vendors across 5 cities → raise funding
```

---

## ⚠️ Challenges & Learnings

### Technical Challenges Faced

| Challenge | Root Cause | Solution |
|---|---|---|
| **30+ second cold starts** | Render free tier spins down after 15 minutes of inactivity | Migrated to Azure App Service B1 (always-on) |
| **5+ second vendor search** | `NullPool` creating new DB connections per request + SQL echo logging | Disabled `echo`, reduced timeouts, added in-memory caching with 5-min TTL |
| **`InvalidSQLStatementNameError` crashes** | SQLAlchemy's query cache holding stale prepared statement references across PgBouncer connection rotations | Set both `statement_cache_size=0` (asyncpg) AND `query_cache_size=0` (SQLAlchemy) |
| **Excessive API polling** | Notification polling every 5 seconds even when SSE was connected | Disabled polling when SSE is active — 80% reduction in API calls |
| **Database security (RLS)** | Row-Level Security not enabled on any table | Enabled RLS on all 11 tables with restrictive `USING(false)` policies |
| **Missing FCM token column** | Mobile push notifications failing silently | Created SQL migration to add `fcm_token` column to `push_subscriptions` |
| **Auth timeout confusion** | Network timeouts during Clerk JWKS fetch returning 401 instead of 503 | Distinguished between auth failures (401) and network errors (503) — prevents unnecessary re-login prompts |
| **Infinite redirect loop** | Next.js config redirect conflicting with Vercel edge redirect for www ↔ non-www | Removed Next.js redirect; let Vercel handle domain canonicalization at edge |

### Key Learnings

1. **"Physics of Latency":** Backend and database MUST be co-located in the same region. Moving Supabase to the same region as the backend (Singapore) reduced query latency from 200ms to <1ms.

2. **NullPool is not free:** While `NullPool` is correct for serverless functions, for a persistent backend server it adds 7-15ms per request in connection overhead. For our use case with PgBouncer, the tradeoff was acceptable.

3. **SQLAlchemy has TWO caches:** The `statement_cache_size` in asyncpg is separate from SQLAlchemy's `query_cache_size`. When using PgBouncer in transaction mode, **both** must be disabled — this took hours to diagnose.

4. **Optimistic UI changes everything:** Updating the UI immediately on user action (before the API responds) makes the app feel 10x faster. The 200-500ms of network latency becomes invisible to the user.

5. **Don't compete with user habits:** The biggest learning from Shark Tank feedback. Building a separate app forces behavior change. Integrating with WhatsApp (where vendors and customers already operate) eliminates the adoption barrier entirely.

6. **Free tiers have hidden costs:** Render free tier had cold starts. Supabase free tier had no backups. "Free" infrastructure often costs more in lost users and reliability than a $7/month paid plan.

7. **API versioning before mobile:** Once a mobile app is published, you can't force-update the API client instantly (unlike web). URL-based versioning (`/api/v1/`) gives you backward compatibility when you inevitably change the API.

---

## 🤝 Contribution Guide

### Getting Started

1. Read the [Setup & Installation](#-setup--installation) section to get your local environment running
2. Read the [Critical Rules](#critical-rules) below — they're non-negotiable
3. Pick an issue from GitHub Issues or create one for your proposed change
4. Follow the branching strategy and PR process

### Critical Rules

> **⚠️ NEVER push directly to `main`.** Direct pushes trigger immediate production deployments.

1. **Always create a branch** from `main` for your feature or fix
2. **Do NOT change the database schema** without discussing with the lead
3. **Do not introduce new dependencies** without approval
4. **Always verify load times** locally before submitting a PR
5. **Test on both desktop and mobile** viewports

### Branch Strategy

| Branch Pattern | Purpose | Example |
|---|---|---|
| `main` | Production-ready code only (protected) | — |
| `feature/<name>` | New features | `feature/whatsapp-integration` |
| `fix/<name>` | Bug fixes | `fix/mobile-menu-overlap` |
| `hotfix/<name>` | Urgent production fixes | `hotfix/auth-timeout` |

### Workflow

```bash
# 1. Get latest main
git checkout main
git pull origin main

# 2. Create feature branch
git checkout -b feature/your-feature-name

# 3. Make changes, test locally

# 4. Stage and commit (follow conventional commits)
git add .
git commit -m "feat: add WhatsApp order webhook handler"

# 5. Push and create PR
git push origin feature/your-feature-name
```

### Commit Message Format

Follow **Conventional Commits**:

```
<type>: <short description>
```

| Type | Use For |
|---|---|
| `feat` | New feature |
| `fix` | Bug fix |
| `refactor` | Code restructuring (no feature change) |
| `style` | Formatting changes (no code change) |
| `docs` | Documentation changes |
| `chore` | Build tasks, dependency updates |
| `assets` | Adding/updating images or media |

### PR Checklist

Before creating a Pull Request:

- [ ] Tested on Chrome/Firefox
- [ ] Tested on mobile viewport (320px–768px)
- [ ] Tested on desktop viewport (1024px+)
- [ ] No console errors
- [ ] Code follows existing style guidelines
- [ ] All images optimized (WebP preferred)
- [ ] TypeScript passes (`npx tsc --noEmit`)
- [ ] Linting passes (`npm run lint` / `ruff check src/`)

### Code Style

- **Frontend:** TypeScript, Tailwind utility classes, mobile-first responsive design
- **Backend:** Python 3.11, async/await, type hints, docstrings
- Functions should be small and focused
- Add comments for complex logic
- Use the existing design system colors and fonts

### Need Help?

- Create a GitHub Issue for bugs or feature requests
- Check `PROGRESS.md` for current project status and decisions made
- Check `ACTION_PLAN.md` for the implementation roadmap

---

## 📜 License

This project is proprietary software developed by the TheLSC team. All rights reserved.

For inquiries about licensing, partnerships, or contributions, please contact the team through the GitHub repository.

---

> *This documentation was generated from a deep analysis of the TheLSC codebase, strategy documents, and implementation progress. Last updated: April 2026.*
]]>
