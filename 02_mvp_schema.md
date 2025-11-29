# Database Schema (PostgreSQL/SQLAlchemy)

## 1. Users Table
* `id`: UUID, PK
* `phone`: String (Unique)
* `role`: Enum ('vendor', 'customer')
* `name`: String

## 2. Vendors Table (The "Kitchen")
* `id`: UUID, PK
* `user_id`: FK to Users
* `business_name`: String
* `address`: Text
* `service_areas`: List[String] (e.g., specific zip codes)
* `is_active`: Boolean

## 3. MenuItems Table
* `id`: UUID, PK
* `vendor_id`: FK to Vendors
* `item_name`: String (e.g., "Full Veg Meal")
* `price`: Decimal
* `description`: String
* `is_available`: Boolean

## 4. CustomerProfile Table
* `id`: UUID, PK
* `user_id`: FK to Users
* `current_address`: Text
* `default_vendor_id`: FK to Vendors (Nullable) -> *Crucial for "Default Vendor" feature*

## 5. Orders Table
* `id`: UUID, PK
* `customer_id`: FK to Users
* `vendor_id`: FK to Vendors
* `status`: Enum ('pending', 'accepted', 'delivered', 'cancelled')
* `total_amount`: Decimal
* `order_date`: DateTime
* `meal_type`: Enum ('lunch', 'dinner')

## 6. OrderItems Table
* `id`: UUID, PK
* `order_id`: FK to Orders
* `menu_item_id`: FK to MenuItems
* `quantity`: Integer
* `price_at_time`: Decimal