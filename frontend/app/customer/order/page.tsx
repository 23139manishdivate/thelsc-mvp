'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useCart } from '@/contexts/CartContext';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Input from '@/components/ui/input';
import Layout from '@/components/Layout';
import { ShoppingCart, Trash2 } from 'lucide-react';

export default function OrderPage() {
    const router = useRouter();
    const { items, totalAmount, removeItem, clearCart } = useCart();
    const [mealType, setMealType] = useState<'lunch' | 'dinner'>('lunch');
    const [isPlacingOrder, setIsPlacingOrder] = useState(false);
    const [error, setError] = useState('');

    const handlePlaceOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (items.length === 0) {
            setError('Your cart is empty');
            return;
        }

        // Check if all items are from the same vendor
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
                // delivery_address is now optional and will use profile address
            });

            // Clear cart and redirect to orders page
            clearCart();
            alert('Order placed successfully!');
            router.push('/customer/orders');
        } catch (error: any) {
            console.error('Error placing order:', error.message || 'Unknown error');
            setError(error.response?.data?.detail || 'Failed to place order');
        } finally {
            setIsPlacingOrder(false);
        }
    };

    if (items.length === 0) {
        return (
            <Layout>
                <div className="max-w-2xl mx-auto">
                    <Card>
                        <CardContent className="py-12 text-center">
                            <ShoppingCart className="w-16 h-16 mx-auto mb-4 text-[hsl(var(--muted-foreground))] opacity-50" />
                            <h3 className="text-xl font-semibold text-[hsl(var(--foreground))] mb-2">
                                Your cart is empty
                            </h3>
                            <p className="text-[hsl(var(--muted-foreground))] mb-6">
                                Add some items from vendor menus to get started
                            </p>
                            <Button onClick={() => router.push('/customer')}>
                                Browse Vendors
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </Layout>
        );
    }

    return (
        <Layout>
            <div className="max-w-4xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Place Order
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        Review your order and complete the details
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Order Items */}
                    <div className="lg:col-span-2">
                        <Card>
                            <CardHeader>
                                <CardTitle>Order Items</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    {items.map((item) => (
                                        <div
                                            key={item.menu_item.id}
                                            className="flex items-start justify-between pb-4 border-b border-[hsl(var(--border))] last:border-0"
                                        >
                                            <div className="flex-1">
                                                <h4 className="font-semibold text-[hsl(var(--foreground))]">
                                                    {item.menu_item.item_name}
                                                </h4>
                                                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                                    ₹{item.menu_item.price} × {item.quantity}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <span className="font-semibold text-[hsl(var(--primary))]">
                                                    ₹{((item.menu_item.price || 0) * item.quantity).toFixed(2)}
                                                </span>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => removeItem(item.menu_item.id)}
                                                >
                                                    <Trash2 className="w-4 h-4 text-[hsl(var(--error))]" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Order Form */}
                    <div>
                        <Card>
                            <CardHeader>
                                <CardTitle>Order Details</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handlePlaceOrder} className="space-y-4">
                                    {/* Meal Type */}
                                    <div>
                                        <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-2">
                                            Meal Type
                                        </label>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setMealType('lunch')}
                                                className={`flex-1 px-4 py-2 rounded-lg border-2 transition-all ${mealType === 'lunch'
                                                    ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/10'
                                                    : 'border-[hsl(var(--border))]'
                                                    }`}
                                            >
                                                Lunch
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setMealType('dinner')}
                                                className={`flex-1 px-4 py-2 rounded-lg border-2 transition-all ${mealType === 'dinner'
                                                    ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/10'
                                                    : 'border-[hsl(var(--border))]'
                                                    }`}
                                            >
                                                Dinner
                                            </button>
                                        </div>
                                    </div>

                                    {/* Total */}
                                    <div className="bg-[hsl(var(--muted))] rounded-lg p-4">
                                        <div className="flex justify-between items-center">
                                            <span className="font-medium text-[hsl(var(--foreground))]">
                                                Total Amount:
                                            </span>
                                            <span className="text-2xl font-bold text-[hsl(var(--primary))]">
                                                ₹{(totalAmount || 0).toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    {error && (
                                        <p className="text-sm text-[hsl(var(--error))]">{error}</p>
                                    )}

                                    <Button
                                        type="submit"
                                        className="w-full"
                                        isLoading={isPlacingOrder}
                                        disabled={isPlacingOrder}
                                    >
                                        Place Order
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </Layout>
    );
}
