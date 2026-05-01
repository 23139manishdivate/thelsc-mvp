# TheLSC - Comprehensive Project Overview

## 1. Executive Summary

**TheLSC** is a full-stack, modern platform designed to connect customers with local tiffin (daily home-cooked meal) vendors. By digitizing the traditional, localized tiffin service landscape, TheLSC acts as a bridge between consumers craving reliable, home-style daily meals and local kitchen operators needing an organized way to handle their business and scale their customer base.

---

## 2. The Problem Statement: What Are We Trying to Solve?

### The Context
In many urban areas, working professionals, students, and individuals living away from home struggle to find affordable, healthy, and convenient daily food options. Ordering from regular restaurants every day is neither healthy nor affordable. **Tiffin services**—local kitchens providing daily or monthly home-cooked meal subscriptions—are the traditional solution.

### The Pain Points
- **For Customers:** Discovering reliable tiffin vendors nearby is heavily reliant on word-of-mouth. Managing daily orders, updating preferences, communicating cancellations, and tracking monthly billing with individual vendors is fragmented (usually handled via WhatsApp or phone calls).
- **For Vendors:** Local tiffin operators often lack the technical resources to digitize their storefront. They struggle with managing daily menus, tracking which customer wants what, handling subscription payments, and expanding their footprint beyond a specialized local reach. 

### The Solution: TheLSC
TheLSC digitizes this entire workflow. It acts as a dedicated logistical and management platform. It gives customers an app-like experience (Progressive Web App) to discover vendors by pincode and manage their daily orders effortlessly. For vendors, it provides a powerful dashboard to update menus, manage kitchen availability, and track orders/revenue systematically.

---

## 3. Comprehensive Feature Set

### 🧑‍💼 Customer Features
- **Location-Based Discovery:** Customers can discover and browse verified tiffin vendors by entering their exact pincode or service area.
- **Quick Ordering System:** Customers can set a "default vendor", streamlining the process for their daily, repeated, or subscription-based meal ordering.
- **Menu Browsing & Ordering:** A rich UI to browse the vendor's daily menu, add items to the cart, and place orders directly.
- **Real-Time Order Tracking:** View order status updates in real-time (e.g., pending, accepted, food preparing, dispatched).
- **Order History & Billing:** A dedicated section to track past orders and effectively manage billing/payments.
- **Progressive Web App (PWA):** Installable on mobile devices for a native app-like experience without needing app store downloads.
- **Real-Time Notifications:** Push notifications and email alerts (via Resend and PyWebPush) regarding order statuses and schedules.
- **Optimistic UI:** Super-fast, lag-free user experience where actions reflect instantly on the UI without waiting for network responses.

### 👨‍🍳 Vendor Features
- **Kitchen Profile Management:** Vendors can create rich profiles, define their service areas (pincodes), and set their kitchen's availability calendar.
- **Dynamic Menu Management:** Create, update, and toggle the availability of specific menu items dynamically based on daily grocery supply.
- **Order Management Dashboard:** Real-time visibility into incoming orders with the ability to accept or reject them seamlessly.
- **Analytics & Revenue Tracking:** Access to rich data dashboards (powered by Recharts) to track order volume, revenue metrics, and customer patterns over time.
- **Scheduled Notifications:** The system allows vendors to schedule messages and delivery updates to their active customer base.

---

## 4. Technical Architecture

TheLSC is engineered as an **A-tier "Modular Monolith" architecture**, specifically designed to handle high global latency efficiency with sub-500ms API responses natively.

### Technology Stack
- **Frontend App:** Built with Next.js 16 (App Router), React, and Tailwind CSS v4. UI components are built combining Radix (Shadcn UI), Tabler Icons, and Framer Motion for premium aesthetics.
- **Core Backend:** Python-based FastAPI server delivering high-throughput async processing.
- **Database Layer:** PostgreSQL managed via SQLAlchemy 2.0 (asyncio) and asyncpg.
- **Authentication:** enterprise-grade JWT-based security using *Clerk*.
- **Caching & Real-Time:** Redis is deeply integrated for Real-Time Pub/Sub (live order updates), session caching, and rate-limiting.
- **Performance Tooling:** Edge-caching strategies, Stale-While-Revalidate (SWR), and extensive connection multiplexing via PgBouncer.

### System Engineering Highlights
- **Strict Frontend/Backend Decoupling:** Frontend acts as the ephemeral, lightning-fast edge layer. Backend stays close to the Database to eradicate "N+1" latency traps.
- **Postgres as an Async Queue:** System implements robust transactional outbox patterns, handling demanding operations precisely without losing data if a crash happens.
- **Observability:** Deep telemetry integrated via Sentry, Azure Monitor, and Checkly for constant uptime monitoring and Web Vitals tracking.

---

## 5. Ongoing Optimization & Future Capabilities
The project is currently adopting advanced architectural shifts:
- Migrating backend workloads to **Azure App Services (B1 tier)** to prevent infrastructure cold starts.
- Expanding **Redis Integration** to cache database responses and lower API Time-To-First-Byte (TTFB) to >200ms.
- Implementation of comprehensive CI/CD deployment pipelines using **GitHub Actions**.
