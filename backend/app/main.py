from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base
from .routers import auth, vendor, customer, notifications

app = FastAPI(
    title="Tiffin Management System",
    description="Backend API for Tiffin Management MVP",
    version="1.0.0"
)

# CORS middleware for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000", 
        "http://127.0.0.1:3000",
        "http://192.168.1.6:3000",  # Network IP for device access
        "http://192.168.1.6:8000"   # Backend API access
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router)
app.include_router(vendor.router)
app.include_router(customer.router)
app.include_router(notifications.router)

@app.get("/")
async def root():
    return {
        "message": "Welcome to Tiffin Management System API",
        "version": "1.0.0",
        "docs": "/docs"
    }

@app.on_event("startup")
async def startup():
    # Create tables on startup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

# Force reload comment
