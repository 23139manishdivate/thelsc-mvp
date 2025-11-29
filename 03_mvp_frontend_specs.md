# Frontend Implementation Guide (React/Next.js + Tailwind)

## Tech Stack
* **Framework:** Next.js 14+ (App Router)
* **Styling:** Tailwind CSS (Mobile-first design)
* **State:** React Context or Zustand
* **Icons:** Lucide React

## View 1: Vendor Dashboard (/vendor)
1.  **Tab 1: My Kitchen:** Form to edit Profile and Add/Edit Menu Items (Cards with "Edit" buttons).
2.  **Tab 2: Orders:** A list of cards. Each card shows:
    * Customer Name & Address
    * Items Ordered (e.g., "2x Veg Thali")
    * Action Buttons: [Accept], [Mark Delivered].
3.  **Tab 3: Accounts:** Simple table showing Date | Customer | Amount | Status.

## View 2: Customer App (/customer)
1.  **Home/Discovery:**
    * *If no Default Vendor set:* Show list of "Vendors Near You".
    * *If Default Vendor set:* Show "Order from [Vendor Name]" card at top.
2.  **Menu View:**
    * List of items from selected vendor.
    * Counter (+ / -) to add items.
    * "Place Order" floating button.
3.  **My Tab (Billing):**
    * Big card showing "Total Due: ₹XXX".
    * List of past orders below it.

## Key UI Logic
* **Default Vendor Switch:** In the Discovery Feed, if a user clicks a vendor, add a button "Set as My Daily Vendor".