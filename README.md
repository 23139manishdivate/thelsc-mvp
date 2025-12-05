# TheLSC

TheLSC is a full-stack platform for connecting customers with tiffin vendors for daily meal ordering.

## Tech Stack

- **Backend**: Flask, PostgreSQL, SQLAlchemy (async)
- **Frontend**: Next.js 15, React, TypeScript
- **Design & UI**: Tailwind CSS, Shadcn UI components
- **Authentication**: JWT tokens
- **Database**: PostgreSQL (production) / SQLite (development)

## Features

### Customer

- Discover vendors by pincode
- Set default vendor for quick ordering
- Browse menus and place orders
- Track order history and billing

### Vendor

- Manage kitchen profile and service areas
- Create and update menu items
- View and manage orders
- Track revenue and analytics

## Quick Start

### Backend

```bash
cd backend
pip install -r requirements.txt

# Set DATABASE_URL environment variable
export DATABASE_URL="postgresql+asyncpg://user:pass@localhost/tiffin_db"

# Initialize database
python test_db_init.py

# Run server
uvicorn app.main:app --reload
```

API available at `http://localhost:8000`  
API docs at `http://localhost:8000/docs`

### Frontend

```bash
cd frontend
npm install

# Set API URL (optional, defaults to localhost:8000)
export NEXT_PUBLIC_API_URL="http://localhost:8000"

# Run dev server
npm run dev
```

App available at `http://localhost:3000`

## Project Structure

```text
├── backend/          # FastAPI backend
│   ├── app/
│   │   ├── routers/ # API endpoints
│   │   ├── models.py
│   │   └── schemas.py
│   └── requirements.txt
├── frontend/        # Next.js frontend
│   ├── app/         # App router pages
│   ├── components/  # React components
│   └── lib/         # Utilities and API client
└── render.yaml      # Render deployment config
```

## Environment Variables

Backend

- `DATABASE_URL` - PostgreSQL connection string
- `SECRET_KEY` - JWT secret key
- `ALLOWED_ORIGINS` - CORS allowed origins (comma-separated)

Frontend

- `NEXT_PUBLIC_API_URL` - Backend API URL

## License
