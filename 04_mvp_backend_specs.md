# Backend API Specs (Python FastAPI)

## Authentication
* Simple JWT based auth.
* `POST /auth/login` (Mobile number login mockup for MVP).

## Vendor Endpoints
* `POST /vendor/profile`: Update kitchen details.
* `POST /vendor/menu`: Add/Update menu items.
* `GET /vendor/orders`: Get orders filtered by date (default: today).
* `PATCH /vendor/orders/{id}`: Update order status.
* `GET /vendor/billing`: Get total revenue sum.

## Customer Endpoints
* `GET /customer/vendors?area={area}`: Discovery feed. Returns list of vendors.
* `POST /customer/set-default`: Set `default_vendor_id` in profile.
* `GET /customer/menu/{vendor_id}`: Get menu items.
* `POST /customer/order`: Place a new order.
* `GET /customer/billing`: Calculate sum of `total_amount` of all past orders.

## Logic Notes
* **Billing Logic:** For MVP, "Billing" is simply a query summing up `total_amount` of all orders where `status` != 'cancelled'.