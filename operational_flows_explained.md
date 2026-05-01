# TheLSC — Operational Flows Explained

> Answers to: How does the WP bot actually connect to the LSC backend for vendors, new customers, and mid-month changes?

---

## Question 1: How Does a Vendor Set Up & Operate?

### The Answer: **Website for Setup, WhatsApp for Daily Operations**

Your existing vendor dashboard (Kitchen Profile, Menu Items, Availability Calendar) is **exactly right** and should NOT be replaced. Here's the split:

```
┌──────────────────────────────────────────────────────────────┐
│              VENDOR OPERATIONS — WHO DOES WHAT               │
├───────────────────────────────┬──────────────────────────────┤
│   LSC WEBSITE (Setup & Mgmt) │   WHATSAPP BOT (Daily Ops)   │
├───────────────────────────────┼──────────────────────────────┤
│ ✅ Create Kitchen Profile     │ ✅ Accept/Reject orders       │
│ ✅ Set Business Name          │ ✅ Update order status        │
│ ✅ Set Address & Pincodes     │ ✅ View today's orders        │
│ ✅ Set Cutoff Times           │ ✅ Send "dispatch all"        │
│ ✅ Add/Edit/Disable Menu Items│ ✅ Quick daily menu change    │
│ ✅ Set Prices                 │ ✅ View daily summary         │
│ ✅ Manage Availability Calendar│ ✅ Receive new order alerts  │
│ ✅ View Analytics & Reports   │                              │
│ ✅ View Revenue Trends        │                              │
│ ✅ Manage Customer List       │                              │
└───────────────────────────────┴──────────────────────────────┘
```

### How Menu Flows to WhatsApp Customer

This is the critical flow you're asking about:

```
STEP 1: Vendor sets up menu on LSC Website
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    Vendor opens LSC website → "My Kitchen" tab
    Adds items: "Veg Thali ₹50", "Mini Veg Thali ₹35"
    Sets descriptions: "poli x3, bhaji, rice"
    Sets prices, availability status
    → All saved to PostgreSQL database ✅

STEP 2: Customer asks for menu on WhatsApp
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    Customer sends "show menu" to TheLSC bot
    ↓
    Bot receives message via Meta webhook
    ↓
    Backend looks up: "Which vendor is this customer's default?"
    ↓
    Backend queries DB: SELECT * FROM menu_items 
                        WHERE vendor_id = {default_vendor_id}
                        AND status = 'available'
    ↓
    Backend formats menu as WhatsApp Interactive List Message
    ↓
    Customer receives:
    ┌────────────────────────────────┐
    │  🍛 Today's Menu               │
    │  AJ's Kitchen                  │
    │  ──────────────────            │
    │  🍱 Veg Thali                  │
    │     poli x3, bhaji, rice       │
    │     ₹50.00                     │
    │                                │
    │  🍱 Mini Veg Thali             │
    │     2x poli, Bhaji             │
    │     ₹35.00                     │
    │                                │
    │  [Order Veg Thali]             │
    │  [Order Mini Veg Thali]        │
    └────────────────────────────────┘
```

### So the vendor does NOT need to type the menu in WhatsApp every day!

```
❌ WRONG APPROACH:
   Vendor types menu in WhatsApp chat → bot stores it → sends to customers
   (Error-prone, tedious, vendor will hate this)

✅ CORRECT APPROACH:
   Vendor sets menu ONCE on website → bot PULLS from database → sends to customers
   (Clean, reliable, vendor sets it and forgets it)
```

### But what about daily menu changes?

There are **two options** depending on vendor preference:

```
OPTION A: Website-Only (Recommended for most vendors)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    Vendor has a FIXED menu (like your screenshots show)
    "Veg Thali ₹50" and "Mini Veg Thali ₹35" are available every day
    
    If vendor wants to add a special item:
    → Opens LSC website → clicks "Add Item" → saves
    → That item automatically shows up when customers ask for menu
    
    If vendor is off for a day:
    → Opens website → marks day as "Unavailable" on calendar
    → Bot tells customers: "AJ's Kitchen is unavailable today"


OPTION B: WhatsApp Quick Update (For daily-changing menus)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    Some vendors change menu daily (different sabzi each day)
    
    Vendor sends to bot: "update menu"
    Bot: "What's today's special? Send item name and price"
    Vendor: "Paneer Bhaji Thali 70"
    Bot: "✅ Added 'Paneer Bhaji Thali ₹70' as today's special.
          Your regular items (Veg Thali ₹50, Mini Veg Thali ₹35)  
          are still active. 
          [Keep All] [Disable Regular Items]"
    
    → Backend creates a TEMPORARY menu item for today
    → Regular menu items remain as-is
    → Tomorrow, the temporary item auto-expires
```

### Vendor Onboarding Flow (Step by Step)

```
VENDOR ONBOARDING — COMPLETE FLOW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

STEP 1: Vendor finds TheLSC (via referral, ad, or field sales)
        → Goes to thelsc.com OR clicks a WhatsApp link

STEP 2: Registration on LSC Website
        → Creates account (phone number + OTP)
        → Fills Kitchen Profile:
           • Business Name: "AJ's Kitchen"
           • Address: "Parvati, Pune"
           • Service Pincodes: "411009"  (comma-separated)
           • Lunch Cutoff: 10:00 AM
           • Dinner Cutoff: 5:00 PM

STEP 3: Menu Setup on LSC Website  
        → Clicks "+ Add Item"
        → Adds: Veg Thali | poli x3, bhaji, rice | ₹50 | Available
        → Adds: Mini Veg Thali | 2x poli, Bhaji | ₹35 | Available
        → (Can add food photos later — shows in WhatsApp catalog)

STEP 4: Availability Calendar on LSC Website
        → Marks which days they're available
        → Green = Available, Red = Unavailable
        → Can mark "Lunch Only" or "Dinner Only" days

STEP 5: WhatsApp Bot Connection
        → LSC system sends a welcome message to vendor's WhatsApp:
           "Welcome to TheLSC! 🎉 
            Your kitchen 'AJ's Kitchen' is now live.
            You'll receive customer orders here.
            Type 'help' to see all commands."
        → Vendor is now connected. Orders will flow into this chat.

STEP 6: Vendor is LIVE
        → Customers in pincode 411009 can now discover this vendor
        → Menu shows up automatically when customers request it
        → Orders come via WhatsApp
        → Everything else managed on website when needed
```

### Why This Hybrid Approach is Best

| Approach | Pros | Cons |
|---|---|---|
| **Menu via Website only** ✅ | Clean, structured, supports images, prices, descriptions, categories | Vendor needs to open website for changes |
| **Menu via WhatsApp only** ❌ | Quick | Error-prone, no images, no structure, hard to edit, vendor types wrong price = disaster |
| **Hybrid (Website + WP quick update)** ✅✅ | Best of both — reliable base menu + flexibility for daily specials | Slightly more complex to build |

---

## Question 2: First-Time Customer Journey

### How Does a New Customer Start?

```
FIRST-TIME CUSTOMER — COMPLETE FLOW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

STEP 1: Customer discovers TheLSC
        → Via WhatsApp forward from friend
        → Via Instagram/Facebook Click-to-WhatsApp ad
        → Via vendor's WhatsApp Status post
        → Via QR code on vendor's delivery bag
        → Via TheLSC website

STEP 2: Customer messages TheLSC bot for the first time
        → Sends "Hi" or clicks the referral link
        
        Bot responds:
        ┌──────────────────────────────────────────┐
        │  Welcome to TheLSC! 🍛                    │
        │                                           │
        │  I help you order daily tiffin from        │
        │  home kitchens near you.                   │
        │                                           │
        │  Let's get you started!                    │
        │  What's your pincode? 📍                   │
        └──────────────────────────────────────────┘

STEP 3: Customer sends pincode
        → Customer types: "411009"
        
        Backend queries: SELECT * FROM vendors 
                         WHERE '411009' = ANY(service_pincodes)
                         AND is_active = true
        
        Bot responds:
        ┌──────────────────────────────────────────────────┐
        │  📍 Found 3 kitchens serving 411009:              │
        │                                                   │
        │  1. 🍳 AJ's Kitchen                               │
        │     ⭐ 4.5 (120 orders) | Veg & Non-Veg           │
        │     Veg Thali ₹50 | Mini Veg Thali ₹35           │
        │                                                   │
        │  2. 🍳 Maa's Tiffin                               │
        │     ⭐ 4.8 (85 orders) | Pure Veg                  │
        │     Daily Thali ₹60 | Economy ₹40                │
        │                                                   │
        │  3. 🍳 Desi Bites                                  │
        │     ⭐ 4.2 (45 orders) | Veg & Non-Veg             │
        │     Full Meal ₹70 | Half Meal ₹45                │
        │                                                   │
        │  [Select AJ's Kitchen]                            │
        │  [Select Maa's Tiffin]                            │
        │  [Select Desi Bites]                              │
        └──────────────────────────────────────────────────┘

STEP 4: Customer selects a vendor (this becomes their "default")
        → Customer taps [Select AJ's Kitchen]
        
        Backend: INSERT INTO wa_customer_mapping (
                     phone_number, default_vendor_id
                 ) VALUES ('919876543210', 'aj_kitchen_uuid')
        
        Bot responds:
        ┌──────────────────────────────────────────┐
        │  ✅ AJ's Kitchen is now your default       │
        │  kitchen!                                  │
        │                                           │
        │  You can change this anytime by typing     │
        │  "change vendor"                           │
        │                                           │
        │  Ready to see today's menu?                │
        │  [Show Menu] [My Profile]                  │
        └──────────────────────────────────────────┘

STEP 5: Customer is now set up — can order daily!
        → From now on, "show menu" pulls AJ's Kitchen's menu
        → All orders go to AJ's Kitchen
        → The customer is a "regular" now
```

### How the "Default Vendor" System Works

This is the core of how every customer gets the **correct menu** from the **correct vendor**:

```
DATABASE: wa_customer_mapping
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

| phone_number  | default_vendor_id | customer_name |
|---------------|-------------------|---------------|
| 919876543210  | aj_kitchen_uuid   | Priya         |
| 919876543211  | maas_tiffin_uuid  | Rahul         |  
| 919876543212  | aj_kitchen_uuid   | Amit          |
| 919876543213  | desi_bites_uuid   | Kavita        |


FLOW: When any customer sends "show menu"
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Customer (919876543210) sends "show menu"
    ↓
Backend receives webhook with from: "919876543210"
    ↓
Backend queries: SELECT default_vendor_id 
                 FROM wa_customer_mapping 
                 WHERE phone_number = '919876543210'
    ↓
Result: aj_kitchen_uuid
    ↓
Backend queries: SELECT * FROM menu_items 
                 WHERE vendor_id = 'aj_kitchen_uuid' 
                 AND status = 'available'
    ↓
Result: Veg Thali ₹50, Mini Veg Thali ₹35
    ↓
Bot sends AJ's Kitchen menu to this customer ✅


SIMULTANEOUSLY...
Customer (919876543211) sends "show menu"
    ↓
Backend looks up → default_vendor = maas_tiffin_uuid
    ↓
Bot sends Maa's Tiffin menu to THIS customer ✅
```

### How Vendor Receives Orders from the Correct Customer

```
ORDER ROUTING — HOW THE CORRECT VENDOR GETS THE ORDER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Customer Priya (default = AJ's Kitchen) orders "Veg Thali"
    ↓
Backend creates order:
    INSERT INTO orders (
        customer_phone: "919876543210",
        customer_name: "Priya",
        vendor_id: "aj_kitchen_uuid",      ← from her default vendor
        items: [{"name": "Veg Thali", "price": 50}],
        status: "pending"
    )
    ↓
Backend looks up AJ's Kitchen owner's phone number
    ↓
Backend sends WhatsApp message to AJ's Kitchen vendor:
    "🔔 New Order #47
     Customer: Priya
     Item: Veg Thali ₹50
     [✅ Accept] [❌ Reject]"
    ↓
ONLY AJ's Kitchen sees this order ✅
Maa's Tiffin sees NOTHING ✅
Desi Bites sees NOTHING ✅
```

### Visual Summary of the Routing

```
                    TheLSC Backend (the brain)
                    ┌──────────────────────┐
                    │  wa_customer_mapping  │
                    │                      │
Priya ──────────────│→ AJ's Kitchen   ─────│──→ AJ's Kitchen vendor WA
Rahul ──────────────│→ Maa's Tiffin   ─────│──→ Maa's Tiffin vendor WA
Amit  ──────────────│→ AJ's Kitchen   ─────│──→ AJ's Kitchen vendor WA
Kavita ─────────────│→ Desi Bites     ─────│──→ Desi Bites vendor WA
                    └──────────────────────┘
                    
    Every customer's message goes through the SAME bot number,
    but the backend ROUTES it to the correct vendor based on
    the default_vendor_id stored in the database.
```

---

## Question 3: Mid-Month Vendor Change & Payment Security

### How a Customer Changes Vendor Mid-Month

```
MID-MONTH VENDOR CHANGE — COMPLETE FLOW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

STEP 1: Customer wants to switch
        Customer sends "change vendor" to bot
        
        Bot: "You're currently with AJ's Kitchen.
              ⚠️ You have a pending bill of ₹850 with them.
              
              You must clear your pending bill before switching.
              [Pay ₹850 Now] [Keep Current Vendor]"

STEP 2: Customer clears dues
        Customer taps [Pay ₹850 Now]
        → UPI payment link sent
        → Customer pays
        → Backend confirms payment via Razorpay webhook

STEP 3: Now customer can switch
        Bot: "✅ Payment received! Bill cleared with AJ's Kitchen.
              
              Available kitchens in 411009:
              1. 🍳 Maa's Tiffin ⭐4.8 | ₹60/day
              2. 🍳 Desi Bites ⭐4.2 | ₹70/day
              
              [Select Maa's Tiffin]
              [Select Desi Bites]"

STEP 4: Customer selects new vendor
        Taps [Select Maa's Tiffin]
        
        Backend:
        UPDATE wa_customer_mapping 
        SET default_vendor_id = 'maas_tiffin_uuid',
            switched_at = NOW()
        WHERE phone_number = '919876543210'

STEP 5: Done! New vendor is active
        Bot: "✅ You're now with Maa's Tiffin!
              Your new billing cycle starts today.
              [Show Menu]"
        
        → All future orders go to Maa's Tiffin
        → Old vendor (AJ's Kitchen) is notified:
          "Customer Priya has left your service.
           Final bill: ₹850 — Paid ✅"
```

### Payment Security for Vendors (The Big Concern)

This is a legitimate concern: **Vendor delivers food for 25 days → customer switches → never pays**

Here are the **built-in protections**:

```
PROTECTION 1: NO SWITCHING WITH UNPAID BILLS (Enforced by system)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    Customer tries to switch vendor
        ↓
    System checks: SELECT SUM(amount) FROM orders 
                   WHERE customer_id = X 
                   AND vendor_id = current_vendor 
                   AND payment_status = 'unpaid'
        ↓
    If unpaid > 0:
        ❌ "You have ₹850 pending with AJ's Kitchen.
            Please pay first to switch."
        [Pay Now]
        
    If unpaid = 0:
        ✅ "You're clear! Choose your new vendor..."


PROTECTION 2: WEEKLY BILLING REMINDERS (Not end-of-month surprise)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    Instead of one big bill at month-end, send WEEKLY summaries:
    
    Every Sunday 8 PM →
    "📊 Weekly Bill Summary:
     This week: 6 orders | ₹360
     Month total so far: ₹1,080
     [Pay Now] [Pay Later]"
    
    Why? Smaller amounts = higher payment compliance.
    ₹360 is easy to pay. ₹1,500 feels painful.


PROTECTION 3: CREDIT LIMIT (Configurable per customer)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    New customer: Credit limit = ₹500 (roughly 1 week of orders)
    
    When unpaid orders reach ₹500:
    Bot: "⚠️ Your outstanding balance is ₹500.
          Please clear your bill to continue ordering.
          [Pay ₹500 Now]"
    ❌ NO MORE ORDERS until they pay
    
    Trusted customer (3+ months, good payment history):
    Credit limit auto-increases to ₹1,500
    

PROTECTION 4: ADVANCE PAYMENT / SUBSCRIPTION (Optional)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    Vendor can require prepaid subscription:
    "Pay ₹1,500 for 30-day tiffin plan (₹50/day)"
    → Customer pays upfront → No credit risk at all
    
    OR: Weekly auto-debit via UPI AutoPay
    → Customer authorizes ₹400/week auto-debit
    → Payment happens automatically every Monday
    → Zero credit risk


PROTECTION 5: CUSTOMER TRUST SCORE (Built over time)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    Backend tracks:
    - Payment history (on-time, late, missed)
    - Order consistency (regular vs sporadic)
    - Cancellation rate
    - Months active
    
    Trust Score: ⭐⭐⭐⭐⭐ (5 stars)
    
    Vendor can see this on their dashboard:
    "Customer Priya — ⭐⭐⭐⭐⭐ — Always pays on time
     Customer Rahul — ⭐⭐⭐ — Sometimes late
     Customer Kavita — ⭐ — 2 missed payments ⚠️"
    
    Vendor can choose to BLOCK low-trust customers
```

### Complete Payment Security Flow

```
┌──────────────────────────────────────────────────────────────────┐
│                 PAYMENT SECURITY LAYERS                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Layer 1: CREDIT LIMIT                                           │
│  ─────────────────────                                           │
│  New customer max unpaid = ₹500                                  │
│  Orders blocked if limit reached                                 │
│                                                                  │
│  Layer 2: WEEKLY BILLING                                         │
│  ────────────────────                                            │
│  Don't let bills pile up                                         │
│  Small weekly payments = better compliance                       │
│                                                                  │
│  Layer 3: NO SWITCH WITHOUT CLEARING DUES                        │
│  ────────────────────────────────────────                        │
│  System enforced — customer CANNOT escape unpaid bills           │
│                                                                  │
│  Layer 4: PREPAID OPTION                                         │
│  ───────────────────                                             │
│  Vendor can require advance payment                              │
│  Eliminates credit risk entirely                                 │
│                                                                  │
│  Layer 5: TRUST SCORE                                            │
│  ────────────────                                                │
│  Vendor can block risky customers proactively                    │
│                                                                  │
│  Layer 6: UPI AUTOPAY                                            │
│  ─────────────────                                               │
│  Auto-debit weekly — no manual payment needed                    │
│  Customer sets it once, payments happen automatically            │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## Summary: How It All Connects

```
┌────────────────────────────────────────────────────────────────────┐
│                    THE BIG PICTURE                                  │
│                                                                    │
│  LSC WEBSITE                     WHATSAPP BOT                      │
│  (Setup & Management)            (Daily Operations)                │
│  ════════════════════            ═════════════════                  │
│                                                                    │
│  VENDOR uses website to:         BOT uses website data to:         │
│  • Set up kitchen profile        • Show menu to customers          │
│  • Create menu items             • Route orders to correct vendor  │
│  • Set prices & availability     • Track payments & bills          │
│  • View analytics                • Enforce credit limits           │
│  • Manage customer list          • Handle vendor switching         │
│                                                                    │
│                    ┌──────────────┐                                 │
│                    │  PostgreSQL  │                                 │
│                    │  DATABASE    │                                 │
│                    │              │                                 │
│  Website WRITES ──→│  menus       │←── Bot READS                   │
│  to database       │  orders      │    from database               │
│                    │  customers   │                                 │
│  Website READS  ──→│  payments    │←── Bot WRITES                  │
│  analytics         │  mappings    │    orders & status              │
│                    └──────────────┘                                 │
│                                                                    │
│  The DATABASE is the single source of truth.                       │
│  Website and Bot are just two different INTERFACES to it.          │
└────────────────────────────────────────────────────────────────────┘
```

> **Key Insight:** The vendor NEVER types menu in WhatsApp. They set it up once on the website. The bot reads from the database and formats it as a WhatsApp interactive message. The website and the bot are two windows into the SAME database.
