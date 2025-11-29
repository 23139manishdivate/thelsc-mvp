# MVP Product Flow: Tiffin Management System

**Version:** MVP-Lite (Focused on Core Transactions)
**Goal:** Connect Customers with Tiffin Vendors for daily meal ordering.

## 1. User Roles
1.  **Vendor (Kitchen Owner):** Manages menu, profile, and incoming orders.
2.  **Customer (User):** Discovers vendors, sets a "Default Vendor," orders daily, tracks bills.

## 2. Vendor Workflow (The "Kitchen" Dashboard)
* **Step 1: Onboarding/Add Kitchen:**
    * Vendor creates profile.
    * **Inputs:** Kitchen Name, Phone Number, Pickup Address (Location), Delivery Area (Pincodes/Zone).
    * **Action:** Create "Menu" (List of Tiffins available, e.g., "Veg Standard", "Chicken Special" with Prices).
* **Step 2: Order Management:**
    * View "Today's Orders" (List of customers who ordered for today).
    * View "Order History" (Past orders).
    * Update Status: Pending -> Accepted -> Delivered.
* **Step 3: Billing:**
    * View "Total Earnings" (Today, This Week).
    * View "Pending Payments" from Customers.

## 3. Customer Workflow (The "Hungry User" App)
* **Step 1: Discovery Feed:**
    * Customer enters their location/area.
    * System shows list of Vendors in that area.
    * Customer clicks a Vendor to see their Menu.
* **Step 2: Set Default Vendor (Crucial Feature):**
    * Customer selects one vendor as their "Default Provider."
    * *Logic:* This makes daily ordering faster. The app remembers this preference.
* **Step 3: Daily Ordering:**
    * Customer opens app -> Sees their Default Vendor's menu first.
    * Selects meal (e.g., 2 Veg Tiffins).
    * Selects "Lunch" or "Dinner".
    * Confirms Order.
* **Step 4: Billing:**
    * View "My Tab" (Total amount due to the vendor).
    * View Order History.

## 4. Simplified Rules for MVP
* **No Online Payments yet:** Cash/UPI on delivery (record transactional data only).
* **No Complex AI Forecasting:** Just raw data lists.
* **One "Default" Vendor per customer:** To keep logic simple.S