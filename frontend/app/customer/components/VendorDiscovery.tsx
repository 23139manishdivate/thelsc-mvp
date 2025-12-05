'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import type { Vendor, MenuItem, VendorLockStatus } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Input from '@/components/ui/input';
import Modal from '@/components/ui/modal';
import { useCart } from '@/contexts/CartContext';
import { MapPin, Star, ShoppingCart, Plus, Minus, Lock, Unlock } from 'lucide-react';

export default function VendorDiscovery() {
    const router = useRouter();
    const [vendors, setVendors] = useState<Vendor[]>([]);
    const [defaultVendor, setDefaultVendor] = useState<Vendor | null>(null);
    const [lockStatus, setLockStatus] = useState<VendorLockStatus | null>(null);
    const [area, setArea] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
    const [vendorMenu, setVendorMenu] = useState<MenuItem[]>([]);
    const [isLoadingMenu, setIsLoadingMenu] = useState(false);
    const [showMenuModal, setShowMenuModal] = useState(false);
    const { items, addItem, updateQuantity, removeItem, totalItems } = useCart();
    const progressBarRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        loadDefaultVendor();
        loadLockStatus();
    }, []);

    // Update progress bar width when lockStatus changes
    useEffect(() => {
        if (progressBarRef.current && lockStatus) {
            const width = Math.min((lockStatus.monthly_order_count / 21) * 100, 100);
            progressBarRef.current.style.width = `${width}%`;
        }
    }, [lockStatus]);

    const [error, setError] = useState<string | null>(null);

    const loadDefaultVendor = async () => {
        try {
            const vendor = await api.customer.getDefaultVendor();
            setDefaultVendor(vendor);
        } catch (error) {
            console.error('Error loading default vendor:', error);
            // Don't show error for default vendor as it might not be set
        }
    };

    const loadLockStatus = async () => {
        try {
            const status = await api.customer.getVendorLockStatus();
            setLockStatus(status);
        } catch (error) {
            console.error('Error loading lock status:', error);
        }
    };

    const handleSearch = async () => {
        // Bug 1 & 2: Validate and trim input
        const trimmedArea = area?.trim();
        if (!trimmedArea || trimmedArea === '') {
            setError('Please enter a pincode to search for vendors.');
            setVendors([]);
            return;
        }

        setIsLoading(true);
        setError(null);
        try {
            // Bug 2: Use trimmed value to avoid sending whitespace-only input
            const data = await api.customer.getVendors(trimmedArea);
            setVendors(Array.isArray(data) ? data : []);
            if (Array.isArray(data) && data.length === 0) {
                setError('No vendors found for this pincode.');
            }
        } catch (error: any) {
            console.error('Error loading vendors:', error.message || 'Unknown error');
            setError('Failed to load vendors. Please try again.');
            // Bug 3: Clear vendors on error to prevent stale data
            setVendors([]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSetDefault = async (vendorId: string) => {
        try {
            await api.customer.setDefaultVendor({ vendor_id: vendorId });
            await loadDefaultVendor();
            await loadLockStatus();
            alert('Default vendor set successfully!');
        } catch (error: any) {
            console.error('Error setting default vendor:', error);

            // Extract error message from response
            const errorMessage = error.response?.data?.detail || 'Failed to set default vendor';

            // Show user-friendly error
            alert(errorMessage);
        }
    };

    const handleViewMenu = async (vendor: Vendor) => {
        setSelectedVendor(vendor);
        setIsLoadingMenu(true);
        setShowMenuModal(true);

        try {
            const menu = await api.customer.getVendorMenu(vendor.id);
            setVendorMenu(Array.isArray(menu) ? menu.filter(item => item.is_available) : []);
        } catch (error) {
            console.error('Error loading menu:', error);
            alert('Failed to load menu');
        } finally {
            setIsLoadingMenu(false);
        }
    };

    const getItemQuantity = (menuItemId: string) => {
        const cartItem = items.find(item => item.menu_item.id === menuItemId);
        return cartItem?.quantity || 0;
    };

    return (
        <div className="space-y-6">
            {/* Default Vendor Section */}
            {defaultVendor && (
                <Card variant="glass" className="border-2 border-[hsl(var(--primary))]">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Star className="w-5 h-5 text-[hsl(var(--primary))] fill-[hsl(var(--primary))]" />
                                <CardTitle>Your Default Vendor</CardTitle>
                            </div>
                            {lockStatus && lockStatus.has_default_vendor && (
                                <div className="flex items-center gap-2">
                                    {lockStatus.is_locked ? (
                                        <div className="flex items-center gap-1 text-sm text-orange-600 dark:text-orange-400">
                                            <Lock className="w-4 h-4" />
                                            <span>Locked</span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
                                            <Unlock className="w-4 h-4" />
                                            <span>Unlocked</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                                <div className="flex-1">
                                    <h3 className="text-xl font-semibold text-[hsl(var(--foreground))]">
                                        {defaultVendor.business_name || 'Unnamed Kitchen'}
                                    </h3>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1 flex items-center gap-1">
                                        <MapPin className="w-4 h-4 flex-shrink-0" />
                                        <span className="break-words">{defaultVendor.address || 'Address not set'}</span>
                                    </p>
                                </div>
                                <Button onClick={() => handleViewMenu(defaultVendor)} className="w-full sm:w-auto">
                                    View Menu
                                </Button>
                            </div>

                            {/* Order Progress Indicator */}
                            {lockStatus && lockStatus.has_default_vendor && (
                                <div className="mt-4 p-3 bg-[hsl(var(--muted))] rounded-lg">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                            Monthly Orders
                                        </span>
                                        <span className={`text-sm font-semibold ${lockStatus.monthly_order_count >= 21
                                            ? 'text-green-600 dark:text-green-400'
                                            : lockStatus.monthly_order_count >= 10
                                                ? 'text-yellow-600 dark:text-yellow-400'
                                                : 'text-red-600 dark:text-red-400'
                                            }`}>
                                            {lockStatus.monthly_order_count} / 21
                                        </span>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 mb-2">
                                        <div
                                            ref={progressBarRef}
                                            className={`h-2.5 rounded-full transition-all ${lockStatus.monthly_order_count >= 21
                                                ? 'bg-green-600'
                                                : lockStatus.monthly_order_count >= 10
                                                    ? 'bg-yellow-600'
                                                    : 'bg-red-600'
                                                }`}
                                        />
                                    </div>

                                    {lockStatus.is_locked && (
                                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                                            {lockStatus.orders_remaining} more {lockStatus.orders_remaining === 1 ? 'order' : 'orders'} needed to change vendor
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Search Section */}
            <Card>
                <CardHeader>
                    <CardTitle>Find Vendors</CardTitle>
                    <CardDescription>Search for vendors by entering your area pincode</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                            placeholder="Enter pincode (e.g., 110001)"
                            value={area}
                            onChange={(e) => {
                                setArea(e.target.value);
                                // Clear vendors and error when pincode changes
                                if (vendors.length > 0) {
                                    setVendors([]);
                                }
                                if (error) {
                                    setError(null);
                                }
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSearch();
                                }
                            }}
                            className="flex-1"
                        />
                        <Button onClick={handleSearch} isLoading={isLoading} className="w-full sm:w-auto">
                            Search
                        </Button>
                    </div>
                    {error && (
                        <div className="mt-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Vendors List */}
            {vendors.length > 0 && (
                <div>
                    <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-4">
                        Available Vendors
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vendors.map((vendor) => (
                            <Card key={vendor.id} hover>
                                <CardHeader>
                                    <CardTitle className="text-lg">
                                        {vendor.business_name || 'Unnamed Kitchen'}
                                    </CardTitle>
                                    <CardDescription className="flex items-center gap-1">
                                        <MapPin className="w-3 h-3" />
                                        {vendor.address || 'Address not set'}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-sm text-[hsl(var(--muted-foreground))]">
                                        <p className="font-medium mb-1">Service Areas:</p>
                                        <p>{vendor.service_areas.join(', ') || 'None'}</p>
                                    </div>
                                </CardContent>
                                <CardFooter>
                                    <div className="flex flex-col sm:flex-row gap-2 w-full">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleViewMenu(vendor)}
                                            className="flex-1 w-full"
                                        >
                                            View Menu
                                        </Button>
                                        {defaultVendor?.id !== vendor.id && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleSetDefault(vendor.id)}
                                                disabled={lockStatus?.is_locked}
                                                title={lockStatus?.is_locked ? `Complete ${lockStatus.orders_remaining} more orders to change vendor` : 'Set as default vendor'}
                                                className="w-full sm:w-auto"
                                            >
                                                {lockStatus?.is_locked ? (
                                                    <>
                                                        <Lock className="w-4 h-4 mr-2" />
                                                        <span className="sm:hidden">Locked</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Star className="w-4 h-4 mr-2" />
                                                        <span className="sm:hidden">Set Default</span>
                                                    </>
                                                )}
                                            </Button>
                                        )}
                                    </div>
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* Menu Modal */}
            <Modal
                isOpen={showMenuModal}
                onClose={() => setShowMenuModal(false)}
                title={selectedVendor?.business_name || 'Menu'}
                size="lg"
            >
                {isLoadingMenu ? (
                    <div className="text-center py-12">
                        <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[hsl(var(--muted-foreground))]">Loading menu...</p>
                    </div>
                ) : vendorMenu.length === 0 ? (
                    <div className="text-center py-12 text-[hsl(var(--muted-foreground))]">
                        <p>No items available</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {vendorMenu.map((item) => {
                            const quantity = getItemQuantity(item.id);

                            return (
                                <div
                                    key={item.id}
                                    className="border border-[hsl(var(--border))] rounded-lg p-4 flex items-center justify-between"
                                >
                                    <div className="flex-1">
                                        <h4 className="font-semibold text-[hsl(var(--foreground))]">
                                            {item.item_name}
                                        </h4>
                                        <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">
                                            {item.description || 'No description'}
                                        </p>
                                        <p className="text-lg font-semibold text-[hsl(var(--primary))] mt-2">
                                            ₹{item.price}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {quantity > 0 ? (
                                            <div className="flex items-center gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => updateQuantity(item.id, quantity - 1)}
                                                >
                                                    <Minus className="w-4 h-4" />
                                                </Button>
                                                <span className="font-semibold min-w-[2rem] text-center">
                                                    {quantity}
                                                </span>
                                                <Button
                                                    size="sm"
                                                    onClick={() => updateQuantity(item.id, quantity + 1)}
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        ) : (
                                            <Button size="sm" onClick={() => addItem(item, 1)}>
                                                <Plus className="w-4 h-4 mr-1" />
                                                Add
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}

                        {totalItems > 0 && (
                            <div className="sticky bottom-0 bg-white dark:bg-[hsl(var(--muted))] p-4 border-t border-[hsl(var(--border))] -mx-6 -mb-6">
                                <Button
                                    className="w-full"
                                    onClick={() => {
                                        setShowMenuModal(false);
                                        // Small delay to ensure modal close animation completes
                                        setTimeout(() => {
                                            router.push('/customer/order');
                                        }, 100);
                                    }}
                                >
                                    <ShoppingCart className="w-4 h-4 mr-2" />
                                    Proceed to Order ({totalItems} items)
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
}