from fastapi import FastAPI
import os
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base
from .routers import auth, vendor, customer, notifications, push

app = FastAPI(
    title="Tiffin Management System",
    description="Backend API for Tiffin Management MVP",
    version="1.0.0"
)

# CORS middleware for frontend integration
# Get allowed origins from environment variable or use defaults
allowed_origins_str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in allowed_origins_str.split(",")]

# Add support for Vercel preview deployments
# You can add your specific Vercel domain if needed
cors_origins = allowed_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"]
)

# Include routers
app.include_router(auth.router)
app.include_router(vendor.router)
app.include_router(customer.router)
app.include_router(notifications.router)
app.include_router(push.router)

@app.get("/")
async def root():
    return {
        "message": "Welcome to Tiffin Management System API",
        "version": "1.0.0",
        "docs": "/docs"
    }

@app.get("/health")
async def health_check():
    """Health check endpoint for monitoring and deployment platforms"""
    return {"status": "healthy"}


@app.on_event("startup")
async def startup():
    # Create tables on startup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

# Force reload comment
