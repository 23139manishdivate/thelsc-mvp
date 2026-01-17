'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useCart } from '@/contexts/CartContext';
import Button from '@/components/ui/button';
import Layout from '@/components/Layout';
import { Modal } from '@/components/ui/modal';
import {
    ShoppingCart,
    Trash2,
    ArrowRight,
    Sun,
    Moon,
    UtensilsCrossed,
    ChefHat,
    Wallet,
    Info,
    CheckCircle2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export default function OrderPage() {
    const router = useRouter();
    const { items, totalAmount, removeItem, clearCart } = useCart();
    const [mealType, setMealType] = useState<'lunch' | 'dinner'>('lunch');
    const [isPlacingOrder, setIsPlacingOrder] = useState(false);
    const [error, setError] = useState('');
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    // Track if order was placed to prevent showing empty cart UI after success
    const [hasPlacedOrder, setHasPlacedOrder] = useState(false);

    // Handle redirect after success modal is closed
    const handleSuccessModalClose = () => {
        setShowSuccessModal(false);
        // Navigate to orders page with active tab
        router.push('/customer/orders');
    };

    const handlePlaceOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (items.length === 0) {
            setError('Your cart is empty');
            return;
        }

        const vendorId = items[0].menu_item.vendor_id;
        const allSameVendor = items.every(item => item.menu_item.vendor_id === vendorId);

        if (!allSameVendor) {
            setError('All items must be from the same vendor');
            return;
        }

        setIsPlacingOrder(true);

        try {
            await api.customer.placeOrder({
                vendor_id: vendorId,
                meal_type: mealType,
                items: items.map(item => ({
                    menu_item_id: item.menu_item.id,
                    quantity: item.quantity,
                })),
            });

            // Mark order as placed FIRST to prevent empty cart UI from showing
            setHasPlacedOrder(true);
            // Show success modal 
            setShowSuccessModal(true);
            // Clear cart AFTER setting states to ensure modal renders
            clearCart();
        } catch (error: unknown) {
            console.error('Error placing order:', error);

            let errorMessage = 'Something went wrong. Please try again.';

            // Robust error extraction from axios/API responses
            if (error && typeof error === 'object') {
                // Check for axios response structure
                if ('response' in error) {
                    const err = error as { response?: { data?: { detail?: string | unknown; message?: string }; status?: number } };
                    const detail = err.response?.data?.detail;
                    const status = err.response?.status;

                    if (typeof detail === 'string') {
                        // Backend provides clear error messages - use them directly
                        errorMessage = detail;
                    } else if (detail && typeof detail === 'object') {
                        // Handle validation errors (array of objects)
                        if (Array.isArray(detail)) {
                            const firstError = detail[0] as { msg?: string; message?: string };
                            errorMessage = firstError?.msg || firstError?.message || 'Validation error. Please check your order.';
                        } else {
                            const detailObj = detail as { msg?: string; message?: string };
                            errorMessage = detailObj?.msg || detailObj?.message || 'An error occurred.';
                        }
                    } else if (err.response?.data?.message) {
                        errorMessage = err.response.data.message;
                    } else if (status === 401) {
                        errorMessage = 'Session expired. Please sign in again.';
                    } else if (status === 404) {
                        errorMessage = 'Vendor or menu item not found.';
                    } else if (status === 500) {
                        errorMessage = 'Server error. Please try again in a moment.';
                    }
                } else if ('message' in error) {
                    // Standard Error object
                    const err = error as { message: string };
                    errorMessage = err.message;
                }
            }

            setError(errorMessage);
        } finally {
            setIsPlacingOrder(false);
        }
    };

    // Success Modal Component - closeOnBackdrop=false ensures user must click the button
    const SuccessModal = () => (
        <Modal isOpen={showSuccessModal} onClose={handleSuccessModalClose} size="sm" closeOnBackdrop={false}>
            <div className="flex flex-col items-center text-center py-4">
                <div className="relative mb-6">
                    <div className="absolute inset-0 bg-emerald-500/20 blur-2xl rounded-full" />
                    <div className="relative bg-linear-to-br from-emerald-500 to-emerald-600 p-5 rounded-full shadow-lg shadow-emerald-500/30">
                        <CheckCircle2 className="w-12 h-12 text-white" />
                    </div>
                </div>

                <h3 className="text-2xl font-bold text-white mb-2">
                    Order Placed Successfully!
                </h3>
                <p className="text-zinc-400 mb-6 max-w-xs">
                    Your {mealType} order has been placed. You can track its status in your orders.
                </p>

                <div className="w-full space-y-3">
                    <Button
                        onClick={handleSuccessModalClose}
                        className="w-full h-12 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-base shadow-lg hover:shadow-emerald-500/20 transition-all"
                    >
                        View Active Orders
                        <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                </div>
            </div>
        </Modal>
    );

    // Show empty cart UI only if cart is empty AND we haven't just placed an order
    // If order was placed, the success modal handles navigation
    if (items.length === 0 && !hasPlacedOrder) {
        return (
            <Layout>
                <div className="min-h-[80vh] flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
                    <div className="relative mb-8">
                        <div className="absolute inset-0 bg-emerald-500/20 blur-3xl rounded-full" />
                        <div className="relative bg-zinc-900 p-8 rounded-3xl border border-white/10 shadow-2xl">
                            <ShoppingCart className="w-16 h-16 text-emerald-500" />
                        </div>
                    </div>
                    <h1 className="text-3xl md:text-4xl font-bold text-white mb-3 text-center">
                        Your cart is empty
                    </h1>
                    <p className="text-zinc-400 text-lg mb-8 text-center max-w-md">
                        Looks like you haven&apos;t added any delicious meals yet. Explore our vendors to find something amazing!
                    </p>
                    <Button
                        onClick={() => router.push('/customer')}
                        className="h-12 px-8 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-lg hover:shadow-emerald-500/25 transition-all text-base group"
                    >
                        Browse Vendors
                        <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                    </Button>
                </div>
            </Layout>
        );
    }

    // Show only success modal after order placement (cart is empty but order was just placed)
    if (hasPlacedOrder) {
        return (
            <Layout>
                <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
                    {/* Success Modal */}
                    <SuccessModal />
                </div>
            </Layout>
        );
    }
    return (
        <Layout>
            <div className="max-w-6xl mx-auto px-4 py-8 md:py-12 animate-in slide-in-from-bottom-4 duration-500">
                <header className="mb-8 md:mb-12 text-center md:text-left">
                    <Badge variant="outline" className="mb-3 text-emerald-500 border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-xs uppercase tracking-wider rounded-full">
                        Checkout
                    </Badge>
                    <h1 className="text-3xl md:text-4xl font-bold text-white mb-2 tracking-tight">
                        Complete your Order
                    </h1>
                    <p className="text-zinc-400 text-base md:text-lg max-w-xl mx-auto md:mx-0">
                        Review your items and select a meal type to finalize your delicious experience.
                    </p>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
                    {/* Left Column: Order Items */}
                    <div className="lg:col-span-7 space-y-4">
                        <div className="flex items-center gap-3 text-lg font-semibold text-white mb-2">
                            <div className="p-1.5 rounded-lg bg-zinc-800/50 border border-white/5">
                                <UtensilsCrossed className="w-4 h-4 text-emerald-500" />
                            </div>
                            <h3>Order Items</h3>
                            <span className="text-xs font-normal text-zinc-500 ml-auto">
                                {items.reduce((acc, item) => acc + item.quantity, 0)} items
                            </span>
                        </div>

                        <div className="space-y-3">
                            {items.map((item) => (
                                <div
                                    key={item.menu_item.id}
                                    className="group relative overflow-hidden bg-zinc-900 border border-white/5 rounded-xl p-3 md:p-4 transition-all hover:border-white/10 hover:shadow-lg hover:shadow-emerald-900/10"
                                >
                                    <div className="absolute top-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => removeItem(item.menu_item.id)}
                                            className="h-7 w-7 p-0 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>

                                    <div className="flex gap-4 items-center">
                                        {/* Item Icon Placeholder or Image */}
                                        <div className="h-16 w-16 shrink-0 rounded-lg bg-zinc-800 flex items-center justify-center border border-white/5">
                                            <ChefHat className="w-6 h-6 text-zinc-600" />
                                        </div>

                                        <div className="flex-1 min-w-0 py-1">
                                            <div className="flex flex-col h-full justify-center">
                                                <div>
                                                    <h4 className="text-base font-semibold text-white mb-1 truncate pr-8">
                                                        {item.menu_item.item_name}
                                                    </h4>
                                                    <p className="text-zinc-400 text-xs md:text-sm">
                                                        Quantity: <span className="text-emerald-400 font-medium">{item.quantity}</span>
                                                    </p>
                                                </div>
                                                <div className="mt-1.5">
                                                    <span className="text-lg font-bold text-white tracking-tight">
                                                        ₹{((item.menu_item.price || 0) * item.quantity).toFixed(2)}
                                                    </span>
                                                    <span className="text-xs text-zinc-500 ml-2">
                                                        (₹{item.menu_item.price} each)
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Right Column: Order Summary & Form */}
                    <div className="lg:col-span-5">
                        <div className="sticky top-24">
                            <form onSubmit={handlePlaceOrder} className="space-y-5">
                                {/* Meal Type Selection */}
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 text-base font-semibold text-white">
                                        <Info className="w-4 h-4 text-emerald-500" />
                                        <h3>Select Meal Type</h3>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setMealType('lunch')}
                                            className={cn(
                                                "relative flex flex-col items-center justify-center p-3 rounded-xl border transition-all duration-200 outline-none focus:ring-2 focus:ring-emerald-500/50",
                                                mealType === 'lunch'
                                                    ? "bg-emerald-500/10 border-emerald-500 shadow-md shadow-emerald-500/10"
                                                    : "bg-zinc-900 border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800"
                                            )}
                                        >
                                            <Sun className={cn("w-6 h-6 mb-2", mealType === 'lunch' ? "text-emerald-400" : "text-zinc-500")} />
                                            <span className={cn("font-medium text-sm", mealType === 'lunch' ? "text-emerald-400" : "text-zinc-400")}>Lunch</span>
                                            {mealType === 'lunch' && (
                                                <div className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
                                            )}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setMealType('dinner')}
                                            className={cn(
                                                "relative flex flex-col items-center justify-center p-3 rounded-xl border transition-all duration-200 outline-none focus:ring-2 focus:ring-emerald-500/50",
                                                mealType === 'dinner'
                                                    ? "bg-indigo-500/10 border-indigo-500 shadow-md shadow-indigo-500/10"
                                                    : "bg-zinc-900 border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800"
                                            )}
                                        >
                                            <Moon className={cn("w-6 h-6 mb-2", mealType === 'dinner' ? "text-indigo-400" : "text-zinc-500")} />
                                            <span className={cn("font-medium text-sm", mealType === 'dinner' ? "text-indigo-400" : "text-zinc-400")}>Dinner</span>
                                            {mealType === 'dinner' && (
                                                <div className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_6px_rgba(99,102,241,0.8)]" />
                                            )}
                                        </button>
                                    </div>
                                </div>

                                {/* Order Summary Card */}
                                <div className="bg-zinc-900 border border-white/10 rounded-2xl p-5 space-y-5 shadow-xl">
                                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                        <Wallet className="w-4 h-4 text-emerald-500" />
                                        Summary
                                    </h3>

                                    <div className="space-y-2">
                                        <div className="flex justify-between text-zinc-400 text-sm">
                                            <span>Subtotal</span>
                                            <span>₹{(totalAmount || 0).toFixed(2)}</span>
                                        </div>
                                        <div className="pt-3 mt-3 border-t border-white/10 flex justify-between items-end">
                                            <div>
                                                <span className="text-xs text-zinc-500 block mb-0.5">Total Amount</span>
                                                <div className="text-2xl font-bold text-white tracking-tight">
                                                    ₹{(totalAmount || 0).toFixed(2)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {error && (
                                        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-red-400 text-sm">
                                            <div className="flex items-start gap-2">
                                                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                                                <div>
                                                    <p className="font-medium">Order could not be placed</p>
                                                    <p className="text-red-400/80 text-xs mt-1">{error}</p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <Button
                                        type="submit"
                                        className="w-full h-12 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-base shadow-lg hover:shadow-emerald-500/20 transition-all active:scale-[0.98]"
                                        isLoading={isPlacingOrder}
                                        disabled={isPlacingOrder}
                                    >
                                        Place Order
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>

            {/* Success Modal */}
            <SuccessModal />
        </Layout>
    );
}
