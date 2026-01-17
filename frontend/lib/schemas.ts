/**
 * Form Validation Schemas
 * 
 * Centralized Zod validation schemas for consistent form validation
 * across the application. These schemas ensure data integrity and
 * provide type-safe form handling.
 * 
 * @module lib/schemas
 */

import { z } from 'zod';

// ============================================================================
// Common Validators
// ============================================================================

/**
 * Indian phone number validation
 * Must start with 6-9 and be exactly 10 digits
 */
export const phoneSchema = z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian phone number');

/**
 * Email validation with common error messages
 */
export const emailSchema = z
    .string()
    .min(1, 'Email is required')
    .email('Please enter a valid email address');

/**
 * Name validation (first name, last name, etc.)
 */
export const nameSchema = z
    .string()
    .min(1, 'Name is required')
    .max(100, 'Name is too long')
    .regex(/^[a-zA-Z\s'-]+$/, 'Name can only contain letters, spaces, hyphens, and apostrophes');

/**
 * Indian pincode validation (6 digits)
 */
export const pincodeSchema = z
    .string()
    .regex(/^[1-9][0-9]{5}$/, 'Please enter a valid 6-digit pincode');

// ============================================================================
// Authentication Schemas
// ============================================================================

/**
 * Role enum for user types
 */
export const roleSchema = z.enum(['customer', 'vendor'], {
    message: 'Please select a valid role'
});

/**
 * Sign up form validation schema
 */
export const signUpSchema = z.object({
    firstName: nameSchema.refine(val => val.trim().length >= 2, {
        message: 'First name must be at least 2 characters'
    }),
    lastName: nameSchema.refine(val => val.trim().length >= 1, {
        message: 'Last name is required'
    }),
    email: emailSchema,
    phone: phoneSchema,
    role: roleSchema,
});

export type SignUpFormData = z.infer<typeof signUpSchema>;

/**
 * Sign in form validation schema
 */
export const signInSchema = z.object({
    email: emailSchema,
    role: z.enum(['customer', 'vendor']).optional(),
});

export type SignInFormData = z.infer<typeof signInSchema>;

/**
 * OTP verification schema
 */
export const otpSchema = z
    .string()
    .length(6, 'OTP must be 6 digits')
    .regex(/^\d+$/, 'OTP must contain only digits');

// ============================================================================
// Vendor Profile Schemas
// ============================================================================

/**
 * Vendor kitchen profile schema
 */
export const vendorProfileSchema = z.object({
    businessName: z
        .string()
        .min(2, 'Business name must be at least 2 characters')
        .max(100, 'Business name is too long'),
    address: z
        .string()
        .min(10, 'Please provide a complete address')
        .max(500, 'Address is too long'),
    pincode: pincodeSchema,
    description: z
        .string()
        .max(1000, 'Description is too long')
        .optional(),
    lunchPrice: z
        .number()
        .min(0, 'Price cannot be negative')
        .max(1000, 'Price seems too high'),
    dinnerPrice: z
        .number()
        .min(0, 'Price cannot be negative')
        .max(1000, 'Price seems too high'),
    lunchCutoffTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Please enter time in HH:MM format'),
    dinnerCutoffTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Please enter time in HH:MM format'),
});

export type VendorProfileFormData = z.infer<typeof vendorProfileSchema>;

// ============================================================================
// Order Schemas
// ============================================================================

/**
 * Meal type enum
 */
export const mealTypeSchema = z.enum(['lunch', 'dinner'], {
    message: 'Please select a valid meal type'
});

/**
 * Place order schema
 */
export const placeOrderSchema = z.object({
    vendorId: z.string().uuid('Invalid vendor ID'),
    mealType: mealTypeSchema,
    items: z.array(z.object({
        menuItemId: z.string().uuid('Invalid menu item ID'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1'),
    })).min(1, 'Please add at least one item to your order'),
    deliveryAddress: z
        .string()
        .min(10, 'Please provide a complete delivery address')
        .max(500, 'Address is too long'),
    specialInstructions: z
        .string()
        .max(500, 'Instructions are too long')
        .optional(),
});

export type PlaceOrderFormData = z.infer<typeof placeOrderSchema>;

/**
 * Order cancellation schema
 */
export const orderCancellationSchema = z.object({
    reason: z
        .string()
        .min(5, 'Please provide a reason for cancellation')
        .max(500, 'Reason is too long'),
});

export type OrderCancellationFormData = z.infer<typeof orderCancellationSchema>;

// ============================================================================
// Menu Item Schemas
// ============================================================================

/**
 * Menu item category enum
 */
export const menuCategorySchema = z.enum(['veg', 'non-veg', 'egg'], {
    message: 'Please select a valid category'
});

/**
 * Menu item meal type availability
 */
export const menuMealTypeSchema = z.enum(['lunch', 'dinner', 'both'], {
    message: 'Please select meal type availability'
});

/**
 * Menu item creation/update schema
 */
export const menuItemSchema = z.object({
    name: z
        .string()
        .min(2, 'Item name must be at least 2 characters')
        .max(100, 'Item name is too long'),
    description: z
        .string()
        .max(500, 'Description is too long')
        .optional(),
    price: z
        .number()
        .min(0, 'Price cannot be negative')
        .max(10000, 'Price seems too high'),
    category: menuCategorySchema,
    isAvailable: z.boolean().default(true),
    mealType: menuMealTypeSchema,
});

export type MenuItemFormData = z.infer<typeof menuItemSchema>;

// ============================================================================
// Customer Profile Schemas
// ============================================================================

/**
 * Customer profile update schema
 */
export const customerProfileSchema = z.object({
    firstName: nameSchema,
    lastName: nameSchema,
    phone: phoneSchema,
    address: z
        .string()
        .min(10, 'Please provide a complete address')
        .max(500, 'Address is too long'),
    pincode: pincodeSchema,
});

export type CustomerProfileFormData = z.infer<typeof customerProfileSchema>;

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Validate form data against a schema and return typed errors
 */
export function validateForm<T extends z.ZodSchema>(
    schema: T,
    data: unknown
): { success: true; data: z.infer<T> } | { success: false; errors: Record<string, string> } {
    const result = schema.safeParse(data);

    if (result.success) {
        return { success: true, data: result.data };
    }

    const errors: Record<string, string> = {};
    const zodError = result.error;

    // Access issues array from ZodError
    if (zodError && 'issues' in zodError) {
        for (const issue of zodError.issues) {
            const path = issue.path.join('.');
            if (!errors[path]) {
                errors[path] = issue.message;
            }
        }
    }

    return { success: false, errors };
}

/**
 * Get the first error for a specific field
 */
export function getFieldError(
    errors: Record<string, string> | undefined,
    field: string
): string | undefined {
    return errors?.[field];
}
