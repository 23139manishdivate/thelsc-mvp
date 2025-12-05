from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from uuid import UUID
from decimal import Decimal

# Auth Schemas
class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str
    password: str
    role: str  # 'customer' or 'vendor'

class LoginRequest(BaseModel):
    email: str
    password: str
    role: Optional[str] = None  # Optional: 'customer' or 'vendor' for role-specific login

class UserResponse(BaseModel):
    id: UUID
    phone: str
    email: str
    role: str
    name: str

    class Config:
        from_attributes = True

class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse
    role: str

class ForgotPasswordRequest(BaseModel):
    email: str

class ForgotPasswordResponse(BaseModel):
    message: str
    reset_link: Optional[str] = None  # Only in development mode

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

class ResetPasswordResponse(BaseModel):
    message: str

# Vendor Schemas
class VendorProfileCreate(BaseModel):
    business_name: str
    address: str
    service_areas: List[str]
    lunch_cutoff_time: Optional[str] = None  # Format: "HH:MM" (24-hour)
    dinner_cutoff_time: Optional[str] = None  # Format: "HH:MM" (24-hour)

class VendorProfileResponse(BaseModel):
    id: UUID
    business_name: str
    address: str
    service_areas: List[str]
    is_active: bool
    lunch_cutoff_time: Optional[str] = None
    dinner_cutoff_time: Optional[str] = None

    class Config:
        from_attributes = True

class MenuItemCreate(BaseModel):
    item_name: str
    price: Decimal
    description: Optional[str] = None
    is_available: bool = True

class MenuItemUpdate(BaseModel):
    item_name: Optional[str] = None
    price: Optional[Decimal] = None
    description: Optional[str] = None
    is_available: Optional[bool] = None

class MenuItemResponse(BaseModel):
    id: UUID
    vendor_id: UUID
    item_name: str
    price: Decimal
    description: Optional[str]
    is_available: bool

    class Config:
        from_attributes = True

class OrderItemResponse(BaseModel):
    id: UUID
    menu_item_id: UUID
    quantity: int
    price_at_time: Decimal
    item_name: Optional[str] = None  # For convenience

    class Config:
        from_attributes = True

class OrderResponse(BaseModel):
    id: UUID
    customer_id: UUID
    vendor_id: UUID
    status: str
    total_amount: Decimal
    order_date: datetime
    meal_type: str
    customer_name: Optional[str] = None
    customer_address: Optional[str] = None
    items: List[OrderItemResponse] = []

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }

class OrderStatusUpdate(BaseModel):
    status: str  # 'pending', 'accepted', 'delivered', 'cancelled'

class BillingResponse(BaseModel):
    total_revenue: Decimal
    order_count: int

class VendorCustomerResponse(BaseModel):
    customer_id: UUID
    customer_name: str
    customer_address: str
    total_billing: Decimal
    order_count: int

class VendorLockStatusResponse(BaseModel):
    has_default_vendor: bool
    default_vendor_id: Optional[UUID] = None
    monthly_order_count: int
    is_locked: bool
    orders_remaining: int


# Customer Schemas
class CustomerProfileCreate(BaseModel):
    current_address: str

class SetDefaultVendorRequest(BaseModel):
    vendor_id: UUID

class VendorDiscoveryResponse(BaseModel):
    id: UUID
    business_name: str
    address: str
    service_areas: List[str]
    is_active: bool
    lunch_cutoff_time: Optional[str] = None
    dinner_cutoff_time: Optional[str] = None

    class Config:
        from_attributes = True

class OrderItemCreate(BaseModel):
    menu_item_id: UUID
    quantity: int

class OrderCreate(BaseModel):
    vendor_id: UUID
    meal_type: str  # 'lunch' or 'dinner'
    items: List[OrderItemCreate]
    delivery_address: Optional[str] = None  # Optional - will use profile address if not provided

class CustomerOrderResponse(BaseModel):
    id: UUID
    vendor_id: UUID
    vendor_name: Optional[str] = None
    status: str
    total_amount: Decimal
    order_date: datetime
    meal_type: str
    items: List[OrderItemResponse] = []

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }

class VendorBillingGroup(BaseModel):
    vendor_id: UUID
    vendor_name: str
    total_amount: Decimal
    orders: List[CustomerOrderResponse] = []

    class Config:
        from_attributes = True

class CustomerBillingResponse(BaseModel):
    total_due: Decimal
    order_count: int
    vendor_groups: List[VendorBillingGroup] = []

# Analytics Schemas
class KPIStats(BaseModel):
    total_revenue: Decimal
    total_orders: int
    avg_order_value: Decimal
    cancellation_rate: float
    revenue_growth: float = 0.0
    orders_growth: float = 0.0

class ChartDataPoint(BaseModel):
    name: str
    value: float
    extra: Optional[dict] = None

class VendorDashboardStats(BaseModel):
    kpi: KPIStats
    revenue_trend: List[ChartDataPoint]
    order_status_distribution: List[ChartDataPoint]
    meal_type_distribution: List[ChartDataPoint]

class CustomerInsight(BaseModel):
    customer_id: UUID
    name: str
    phone: str
    total_orders: int
    total_spend: Decimal
    last_order_date: Optional[datetime]
    days_since_last_order: int
    loyalty_tier: str
    status: str

class MenuMatrixItem(BaseModel):
    id: UUID
    name: str
    price: Decimal
    quantity_sold: int
    total_revenue: Decimal
    quadrant: str # 'Star', 'Cash Cow', 'Puzzle', 'Dog'

