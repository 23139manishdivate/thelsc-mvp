from sqlalchemy import Column, String, Boolean, Integer, ForeignKey, Enum, Text, Numeric, DateTime, JSON
from sqlalchemy.orm import relationship
import uuid
import datetime
from .database import Base, DATABASE_URL
import os

# Detect database type from URL
db_url = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")
is_postgres = 'postgresql' in db_url or 'asyncpg' in db_url

if is_postgres:
    from sqlalchemy.dialects.postgresql import UUID, ARRAY
    UUIDType = UUID(as_uuid=True)
    def uuid_default():
        return uuid.uuid4()
    ArrayType = lambda: ARRAY(String)
else:
    # SQLite uses String for UUIDs and JSON for arrays
    UUIDType = String(36)
    def uuid_default():
        return str(uuid.uuid4())
    ArrayType = lambda: JSON

# Import timezone utility
from .utils.timezone import get_ist_now

class User(Base):
    __tablename__ = "users"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    phone = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum('vendor', 'customer', name='user_roles', create_constraint=True, native_enum=False), nullable=False)
    name = Column(String, nullable=False)

    vendor_profile = relationship("Vendor", back_populates="user", uselist=False)
    customer_profile = relationship("CustomerProfile", back_populates="user", uselist=False)

class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    business_name = Column(String, nullable=False)
    address = Column(Text, nullable=False)
    service_areas = Column(ArrayType(), nullable=True)
    is_active = Column(Boolean, default=True)
    lunch_cutoff_time = Column(String, nullable=True)  # Format: "HH:MM" (24-hour)
    dinner_cutoff_time = Column(String, nullable=True)  # Format: "HH:MM" (24-hour)

    user = relationship("User", back_populates="vendor_profile")
    menu_items = relationship("MenuItem", back_populates="vendor")
    orders = relationship("Order", back_populates="vendor")

class MenuItem(Base):
    __tablename__ = "menu_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False)
    item_name = Column(String, nullable=False)
    price = Column(Numeric(10, 2), nullable=False)
    description = Column(String, nullable=True)
    is_available = Column(Boolean, default=True)

    vendor = relationship("Vendor", back_populates="menu_items")

class CustomerProfile(Base):
    __tablename__ = "customer_profiles"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    current_address = Column(Text, nullable=False)
    default_vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True)

    user = relationship("User", back_populates="customer_profile")
    default_vendor = relationship("Vendor")

class Order(Base):
    __tablename__ = "orders"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    customer_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False)
    status = Column(Enum('pending', 'accepted', 'delivered', 'cancelled', name='order_status', create_constraint=True, native_enum=False), default='pending')
    total_amount = Column(Numeric(10, 2), nullable=False)
    order_date = Column(DateTime, default=get_ist_now)
    meal_type = Column(Enum('lunch', 'dinner', name='meal_types', create_constraint=True, native_enum=False), nullable=False)
    customer_address = Column(Text, nullable=True)  # Delivery address for the order

    customer = relationship("User", foreign_keys=[customer_id])
    vendor = relationship("Vendor", back_populates="orders")
    items = relationship("OrderItem", back_populates="order")

class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    order_id = Column(UUIDType, ForeignKey("orders.id"), nullable=False)
    menu_item_id = Column(UUIDType, ForeignKey("menu_items.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    price_at_time = Column(Numeric(10, 2), nullable=False)

    order = relationship("Order", back_populates="items")
    menu_item = relationship("MenuItem")

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    message = Column(String, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=get_ist_now)
    type = Column(Enum('order_update', 'system', name='notification_types', create_constraint=True, native_enum=False), nullable=False)

    user = relationship("User", back_populates="notifications")

class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String, unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=get_ist_now)

    user = relationship("User")

# Add back_populates to User model
User.notifications = relationship("Notification", back_populates="user", order_by="desc(Notification.created_at)")
