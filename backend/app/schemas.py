from pydantic import BaseModel, Field, validator
from typing import List, Optional, Dict, Any, Literal
from datetime import datetime, date
from uuid import UUID
from decimal import Decimal
from enum import Enum

# Auth Schemas
class RegisterRequest(BaseModel):
    """Legacy registration request (kept for backwards compatibility)."""
    name: str
    email: str
    phone: str
    password: str
    role: str  # 'customer' or 'vendor'

class LoginRequest(BaseModel):
    """Legacy login request (kept for backwards compatibility)."""
    email: str
    password: str
    role: Optional[str] = None  # Optional: 'customer' or 'vendor' for role-specific login

class UserResponse(BaseModel):
    """Standard user response schema."""
    id: UUID
    clerk_id: Optional[str] = None  # Clerk user ID (if using Clerk auth)
    phone: Optional[str] = None  # Optional now that Clerk users may not have phone
    email: str
    role: str
    name: str

    class Config:
        from_attributes = True

class LoginResponse(BaseModel):
    """Legacy login response (kept for backwards compatibility)."""
    access_token: str
    token_type: str
    user: UserResponse
    role: str


# ==================== CLERK AUTH SCHEMAS ====================

class UserSyncRequest(BaseModel):
    """
    Request to sync a user from Clerk to local database.
    Called after successful Clerk authentication.
    """
    email: str
    name: str
    role: Literal['customer', 'vendor']
    phone: Optional[str] = None

class UserSyncResponse(BaseModel):
    """Response from user sync endpoint."""
    id: str
    clerk_id: str
    email: str
    name: str
    phone: Optional[str] = None
    role: str
    is_new_user: bool = False

    class Config:
        from_attributes = True

class ClerkUserResponse(BaseModel):
    """User response for Clerk-authenticated requests."""
    id: str
    clerk_id: str
    email: str
    name: str
    phone: Optional[str] = None
    role: str

    class Config:
        from_attributes = True


# ==================== PASSWORD RESET SCHEMAS (KEPT FOR RESEND) ====================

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
    # Cancellation tracking
    cancellation_reason: Optional[str] = None
    cancelled_by: Optional[UUID] = None
    cancelled_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }


# Order Status Enum for validation
class OrderStatusEnum(str, Enum):
    pending = 'pending'
    accepted = 'accepted'
    delivered = 'delivered'
    cancelled_by_customer = 'cancelled_by_customer'
    cancelled_by_vendor = 'cancelled_by_vendor'


class OrderStatusUpdate(BaseModel):
    """Update order status with optional cancellation reason."""
    status: str  # 'pending', 'accepted', 'delivered', 'cancelled_by_customer', 'cancelled_by_vendor'
    cancellation_reason: Optional[str] = None  # Required when status is 'cancelled_by_vendor'
    
    @validator('cancellation_reason')
    def validate_cancellation_reason(cls, v, values):
        status = values.get('status')
        if status == 'cancelled_by_vendor' and not v:
            raise ValueError('cancellation_reason is required when cancelling as vendor')
        return v

class BillingResponse(BaseModel):
    total_revenue: Decimal
    order_count: int

class VendorCustomerResponse(BaseModel):
    customer_id: UUID
    customer_name: str
    customer_address: str
    total_billing: Decimal
    order_count: int

class VendorCustomerDirectoryItem(BaseModel):
    customer_id: UUID
    customer_name: str
    customer_phone: Optional[str] = None
    total_billing: Decimal
    order_count: int
    last_order_date: Optional[datetime]
    is_subscriber: bool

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


# ==================== NOTIFICATION SCHEMAS ====================

class NotificationTypeEnum(str, Enum):
    """All supported notification types."""
    # Order Lifecycle - Customer Recipients
    order_accepted = 'order_accepted'
    order_delivered = 'order_delivered'
    order_cancelled_by_vendor = 'order_cancelled_by_vendor'
    
    # Order Lifecycle - Vendor Recipients
    new_order = 'new_order'
    order_cancelled_by_customer = 'order_cancelled_by_customer'
    
    # Availability - Customer Recipients
    vendor_unavailable_lunch = 'vendor_unavailable_lunch'
    vendor_unavailable_dinner = 'vendor_unavailable_dinner'
    vendor_unavailable_full_day = 'vendor_unavailable_full_day'
    
    # System
    system_announcement = 'system_announcement'
    welcome = 'welcome'
    
    # Legacy
    order_update = 'order_update'
    system = 'system'


class NotificationResponse(BaseModel):
    """Enhanced notification response with all fields."""
    id: str
    type: str
    title: Optional[str] = None
    message: str
    data: Optional[Dict[str, Any]] = None
    is_read: bool
    is_critical: bool = False
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }


class NotificationListResponse(BaseModel):
    """Response for notification list with pagination."""
    notifications: List[NotificationResponse]
    total: int
    unread_count: int


class UnreadCountResponse(BaseModel):
    """Response for unread notification count."""
    count: int


class MarkReadRequest(BaseModel):
    """Request to mark notifications as read."""
    notification_ids: Optional[List[str]] = None  # If None, mark all as read


# ==================== VENDOR AVAILABILITY SCHEMAS ====================

class VendorAvailabilityCreate(BaseModel):
    """Create or update vendor availability for a date."""
    date: date
    lunch_available: bool = True
    dinner_available: bool = True


class VendorAvailabilityResponse(BaseModel):
    """Response for vendor availability record."""
    id: UUID
    vendor_id: UUID
    date: date
    lunch_available: bool
    dinner_available: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None,
            date: lambda v: v.isoformat() if v else None
        }


class VendorAvailabilityBulkCreate(BaseModel):
    """Create availability for multiple dates."""
    dates: List[VendorAvailabilityCreate]


class AvailabilityChangeResponse(BaseModel):
    """Response when availability change affects orders."""
    availability: VendorAvailabilityResponse
    affected_order_count: int
    affected_order_ids: List[str]
    notifications_sent: int


class MealAvailability(BaseModel):
    """Availability for a single day."""
    lunch: bool
    dinner: bool


class VendorAvailabilityDisplay(BaseModel):
    """Availability info for customer-facing display."""
    today: MealAvailability
    tomorrow: MealAvailability


class VendorDiscoveryWithAvailability(BaseModel):
    """Extended vendor discovery response with availability."""
    id: UUID
    business_name: str
    address: str
    service_areas: List[str]
    is_active: bool
    lunch_cutoff_time: Optional[str] = None
    dinner_cutoff_time: Optional[str] = None
    availability: VendorAvailabilityDisplay

    class Config:
        from_attributes = True


# ==================== NOTIFICATION PREFERENCE SCHEMAS ====================

class NotificationChannelPreference(BaseModel):
    """Preference for a single notification type."""
    push: bool = True
    in_app: bool = True


class NotificationPreferencesUpdate(BaseModel):
    """Update notification preferences."""
    push_enabled: Optional[bool] = None
    in_app_enabled: Optional[bool] = None
    preferences: Optional[Dict[str, NotificationChannelPreference]] = None


class NotificationPreferencesResponse(BaseModel):
    """Response for notification preferences."""
    push_enabled: bool
    in_app_enabled: bool
    preferences: Optional[Dict[str, NotificationChannelPreference]] = None

    class Config:
        from_attributes = True


# ==================== PUSH SUBSCRIPTION SCHEMAS ====================

class PushSubscriptionKeys(BaseModel):
    """Web push subscription keys."""
    p256dh: str
    auth: str


class PushSubscriptionCreate(BaseModel):
    """Create a push subscription with optional FCM token for hybrid delivery."""
    endpoint: str
    keys: PushSubscriptionKeys
    fcm_token: Optional[str] = None  # Firebase Cloud Messaging token
    device_type: Optional[str] = None  # 'web', 'android', 'ios', 'desktop'


class PushSubscriptionResponse(BaseModel):
    """Response for push subscription."""
    id: UUID
    endpoint: str
    created_at: datetime
    last_used_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }


# ==================== CUSTOMER ORDER RESPONSE (ENHANCED) ====================

class CustomerOrderResponseEnhanced(BaseModel):
    """Enhanced customer order response with cancellation info."""
    id: UUID
    vendor_id: UUID
    vendor_name: Optional[str] = None
    status: str
    total_amount: Decimal
    order_date: datetime
    meal_type: str
    items: List[OrderItemResponse] = []
    # Cancellation info
    cancellation_reason: Optional[str] = None
    cancelled_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        json_encoders = {
            datetime: lambda v: v.isoformat() if v else None
        }

