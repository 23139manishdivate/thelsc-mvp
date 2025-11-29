# Tiffin Management System - Backend

Backend API for the Tiffin Management System MVP built with FastAPI and PostgreSQL.

## Tech Stack

- **Framework**: FastAPI
- **Database**: PostgreSQL with SQLAlchemy (async)
- **Authentication**: JWT (Mock login for MVP)
- **Database Driver**: AsyncPG

## Project Structure

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py           # FastAPI app entry point
│   ├── database.py       # Database connection
│   ├── models.py         # SQLAlchemy models
│   ├── schemas.py        # Pydantic schemas
│   └── routers/
│       ├── __init__.py
│       ├── auth.py       # Authentication endpoints
│       ├── vendor.py     # Vendor endpoints
│       └── customer.py   # Customer endpoints
├── requirements.txt
└── test_db_init.py      # Database initialization script
```

## Setup Instructions

### 1. Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 2. Configure Database

Create a `.env` file in the `backend` directory:

```env
DATABASE_URL=postgresql+asyncpg://postgres:password@localhost/tiffin_db
```

Or set the environment variable directly.

### 3. Create Database

Ensure PostgreSQL is running and create the database:

```sql
CREATE DATABASE tiffin_db;
```

### 4. Initialize Database Tables

Run the initialization script:

```bash
python test_db_init.py
```

### 5. Run the Application

```bash
uvicorn app.main:app --reload
```

The API will be available at `http://localhost:8000`

## API Documentation

Once the server is running, visit:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## API Endpoints

### Authentication
- `POST /auth/login` - Login (creates customer if doesn't exist)
- `POST /auth/register-vendor` - Register as vendor

### Vendor Endpoints (Requires vendor authentication)
- `POST /vendor/profile` - Update kitchen details
- `GET /vendor/profile` - Get kitchen profile
- `POST /vendor/menu` - Add menu item
- `GET /vendor/menu` - Get all menu items
- `PATCH /vendor/menu/{item_id}` - Update menu item
- `GET /vendor/orders?order_date=YYYY-MM-DD` - Get orders (default: today)
- `PATCH /vendor/orders/{order_id}` - Update order status
- `GET /vendor/billing` - Get total revenue

### Customer Endpoints (Requires customer authentication)
- `POST /customer/profile` - Update profile (address)
- `GET /customer/vendors?area={area}` - Discover vendors
- `POST /customer/set-default` - Set default vendor
- `GET /customer/default-vendor` - Get default vendor
- `GET /customer/menu/{vendor_id}` - Get vendor menu
- `POST /customer/order` - Place order
- `GET /customer/orders` - Get my orders
- `GET /customer/billing` - Get total bill

## Authentication

All authenticated endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

Get the token from the `/auth/login` or `/auth/register-vendor` endpoints.

## Example Workflow

### 1. Register Vendor
```bash
curl -X POST http://localhost:8000/auth/register-vendor \
  -H "Content-Type: application/json" \
  -d '{"phone": "9876543210"}'
```

### 2. Update Vendor Profile
```bash
curl -X POST http://localhost:8000/vendor/profile \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "business_name": "My Kitchen",
    "address": "123 Main St",
    "service_areas": ["110001", "110002"]
  }'
```

### 3. Add Menu Item
```bash
curl -X POST http://localhost:8000/vendor/menu \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "item_name": "Veg Thali",
    "price": 120.00,
    "description": "Complete vegetarian meal",
    "is_available": true
  }'
```

### 4. Customer Login
```bash
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone": "9123456789"}'
```

### 5. Discover Vendors
```bash
curl http://localhost:8000/customer/vendors?area=110001
```

### 6. Place Order
```bash
curl -X POST http://localhost:8000/customer/order \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "vendor_id": "<vendor_uuid>",
    "meal_type": "lunch",
    "items": [
      {
        "menu_item_id": "<menu_item_uuid>",
        "quantity": 2
      }
    ]
  }'
```

## Database Schema

See `02_mvp_schema.md` for detailed schema information.

## Development Notes

- JWT secret key is hardcoded in the code. Change it in production via environment variable.
- CORS is configured for `localhost:3000` and `localhost:3001` (Next.js default ports).
- All currency values use `Decimal` for precision.
- UUIDs are used for all primary keys.

## Next Steps

- Add proper JWT secret management via environment variables
- Add input validation and error handling
- Add rate limiting
- Add logging
- Add tests
