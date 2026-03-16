'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import type { Vendor, MenuItem, VendorLockStatus } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Input from '@/components/ui/input';
import Modal from '@/components/ui/modal';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { MapPin, Star, ShoppingCart, Plus, Minus, Lock, Unlock, Sun, Moon } from 'lucide-react';

/**
 * Get current IST time as a Date object
 */
function getISTNow(): Date {
    const now = new Date();
    const utcTime = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
    const istOffset = 5.5 * 60 * 60 * 1000;
    return new Date(utcTime + istOffset);
}

/**
 * Calculate time remaining until a cutoff time (HH:MM format)
 * Returns { hours, minutes, seconds, isPast } 
 */
function getTimeUntilCutoff(cutoffTimeStr: string): { hours: number; minutes: number; seconds: number; isPast: boolean; totalSeconds: number } {
    const istNow = getISTNow();
    const [cutoffHour, cutoffMinute] = cutoffTimeStr.split(':').map(Number);
    
    // Create cutoff datetime for today in IST
    const cutoffDate = new Date(istNow);
    cutoffDate.setHours(cutoffHour, cutoffMinute, 0, 0);
    
    const diffMs = cutoffDate.getTime() - istNow.getTime();
    
    if (diffMs <= 0) {
        return { hours: 0, minutes: 0, seconds: 0, isPast: true, totalSeconds: 0 };
    }
    
    const totalSeconds = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    return { hours, minutes, seconds, isPast: false, totalSeconds };
}

/**
 * Real-time countdown timer component for meal cutoff times
 */
function CutoffTimer({ lunchCutoff, dinnerCutoff }: { lunchCutoff?: string; dinnerCutoff?: string }) {
    const [, setTick] = useState(0);
    
    // Re-render every second for live countdown
    useEffect(() => {
        const interval = setInterval(() => setTick(t => t + 1), 1000);
        return () => clearInterval(interval);
    }, []);
    
    if (!lunchCutoff && !dinnerCutoff) return null;
    
    const lunchTime = lunchCutoff ? getTimeUntilCutoff(lunchCutoff) : null;
    const dinnerTime = dinnerCutoff ? getTimeUntilCutoff(dinnerCutoff) : null;
    
    const formatTime = (h: number, m: number, s: number) => {
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    };
    
    const isUrgent = (totalSeconds: number) => totalSeconds > 0 && totalSeconds < 1800; // < 30 min
    
    return (
        <div className="flex flex-wrap gap-2 mt-2">
            {lunchTime && (
                <div className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${
                    lunchTime.isPast 
                        ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                        : isUrgent(lunchTime.totalSeconds)
                            ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 animate-pulse'
                            : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                }`}>
                    <Sun className="w-3.5 h-3.5" />
                    <span>Lunch:</span>
                    {lunchTime.isPast ? (
                        <span className="font-semibold">Closed</span>
                    ) : (
                        <span className="font-mono font-semibold tabular-nums">
                            {formatTime(lunchTime.hours, lunchTime.minutes, lunchTime.seconds)}
                        </span>
                    )}
                </div>
            )}
            {dinnerTime && (
                <div className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${
                    dinnerTime.isPast 
                        ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                        : isUrgent(dinnerTime.totalSeconds)
                            ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 animate-pulse'
                            : 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20'
                }`}>
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dinner:</span>
                    {dinnerTime.isPast ? (
                        <span className="font-semibold">Closed</span>
                    ) : (
                        <span className="font-mono font-semibold tabular-nums">
                            {formatTime(dinnerTime.hours, dinnerTime.minutes, dinnerTime.seconds)}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

export default function VendorDiscovery() {
    const router = useRouter();
    const { isSynced } = useAuth();
    const [vendors, setVendors] = useState<Vendor[]>([]);
    const [defaultVendor, setDefaultVendor] = useState<Vendor | null>(null);
    const [lockStatus, setLockStatus] = useState<VendorLockStatus | null>(null);
    const [area, setArea] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
    const [vendorMenu, setVendorMenu] = useState<MenuItem[]>([]);
    const [isLoadingMenu, setIsLoadingMenu] = useState(false);
    const [showMenuModal, setShowMenuModal] = useState(false);
    const [showConfirmDefaultModal, setShowConfirmDefaultModal] = useState(false);
    const [pendingVendor, setPendingVendor] = useState<Vendor | null>(null);
    const { items, addItem, updateQuantity, totalItems } = useCart();


    // Only load data after user is synced to backend
    useEffect(() => {
        if (isSynced) {
            loadDefaultVendor();
            loadLockStatus();
        }
    }, [isSynced]);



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
        } catch (error: unknown) {
            console.error('Error loading vendors:', error instanceof Error ? error.message : 'Unknown error');
            setError('Failed to load vendors. Please try again.');
            // Bug 3: Clear vendors on error to prevent stale data
            setVendors([]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSetDefault = async () => {
        if (!pendingVendor) return;

        try {
            await api.customer.setDefaultVendor({ vendor_id: pendingVendor.id });
            await loadDefaultVendor();
            await loadLockStatus();
            // Close modal after success
            setShowConfirmDefaultModal(false);
            setPendingVendor(null);
            alert('Default vendor set successfully!');
        } catch (error: unknown) {
            console.error('Error setting default vendor:', error);

            // Extract error message from response
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to set default vendor';

            // Show user-friendly error
            alert(errorMessage);
            // Close modal on error too
            setShowConfirmDefaultModal(false);
        }
    };

    const confirmSetDefault = (vendor: Vendor) => {
        setPendingVendor(vendor);
        setShowConfirmDefaultModal(true);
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
                <Card className="bg-[hsl(var(--card))] dark:bg-[hsl(var(--muted))] border border-[hsl(var(--primary))]/20 shadow-xl">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Star className="w-5 h-5 text-[hsl(var(--primary))] fill-[hsl(var(--primary))]" />
                                <CardTitle className="text-[hsl(var(--primary))]">Default Vendor</CardTitle>
                            </div>
                            {lockStatus && lockStatus.has_default_vendor && (
                                <div className="flex items-center gap-2">
                                    {lockStatus.is_locked ? (
                                        <div className="flex items-center gap-1 text-sm text-orange-500 bg-orange-500/10 px-2.5 py-1 rounded-full border border-orange-500/20">
                                            <Lock className="w-3.5 h-3.5" />
                                            <span>Locked</span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1 text-sm text-[hsl(var(--primary))] bg-[hsl(var(--primary))]/10 px-2.5 py-1 rounded-full border border-[hsl(var(--primary))]/20">
                                            <Unlock className="w-3.5 h-3.5" />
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
                                    <h3 className="text-2xl font-bold text-[hsl(var(--foreground))] tracking-tight">
                                        {defaultVendor.business_name || 'Unnamed Kitchen'}
                                    </h3>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1 flex items-center gap-1">
                                        <MapPin className="w-4 h-4 shrink-0" />
                                        <span className="wrap-break-word">{defaultVendor.address || 'Address not set'}</span>
                                    </p>
                                    {/* Real-time cutoff countdown timers */}
                                    <CutoffTimer 
                                        lunchCutoff={defaultVendor.lunch_cutoff_time} 
                                        dinnerCutoff={defaultVendor.dinner_cutoff_time} 
                                    />
                                </div>
                                <Button
                                    onClick={() => handleViewMenu(defaultVendor)}
                                    className="w-full sm:w-auto rounded-xl bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/90 text-[hsl(var(--primary-foreground))] shadow-lg hover:shadow-[hsl(var(--primary))]/20 transition-all duration-200 border-0 font-semibold"
                                >
                                    View Menu
                                </Button>
                            </div>

                            {/* Order Progress Indicator */}
                            {lockStatus && lockStatus.has_default_vendor && (
                                <div className="mt-6 pt-4 border-t border-[hsl(var(--border))]">
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                            Monthly Progress
                                        </span>
                                        <span className="text-sm font-semibold text-[hsl(var(--primary))]">
                                            {lockStatus.monthly_order_count} <span className="text-[hsl(var(--muted-foreground))]">/</span> 21
                                        </span>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="w-full bg-[hsl(var(--muted))] rounded-full h-1.5 mb-3 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-linear-to-r from-[hsl(var(--primary))] to-[hsl(var(--primary))]/70 shadow-[0_0_8px_hsl(var(--primary)/0.3)] transition-all duration-500 ease-out"
                                            style={{ width: `${Math.min((lockStatus.monthly_order_count / 21) * 100, 100)}%` }}
                                        />
                                    </div>

                                    {lockStatus.is_locked ? (
                                        <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">
                                            {lockStatus.orders_remaining} more {lockStatus.orders_remaining === 1 ? 'order' : 'orders'} needed to change vendor
                                        </p>
                                    ) : (
                                        <p className="text-xs text-[hsl(var(--primary))] font-medium">
                                            Vendor change unlocked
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
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                        <CardTitle>Find Vendors</CardTitle>
                        <CardDescription className="mt-0!">
                            Search for vendors by entering your area pincode
                        </CardDescription>
                    </div>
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
                                    {/* Real-time cutoff countdown timers */}
                                    <CutoffTimer 
                                        lunchCutoff={vendor.lunch_cutoff_time} 
                                        dinnerCutoff={vendor.dinner_cutoff_time} 
                                    />
                                </CardContent>
                                <CardFooter>
                                    <div className="flex items-center gap-3 w-full">
                                        <Button
                                            size="sm"
                                            onClick={() => handleViewMenu(vendor)}
                                            className="flex-1 rounded-xl bg-linear-to-r from-[hsl(var(--primary))] to-[hsl(var(--primary))]/80 hover:to-[hsl(var(--primary))] text-white shadow-md hover:shadow-lg transition-all duration-200 border-0 font-semibold"
                                        >
                                            View Menu
                                        </Button>
                                        {defaultVendor?.id !== vendor.id && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => confirmSetDefault(vendor)}
                                                disabled={lockStatus?.is_locked}
                                                title={lockStatus?.is_locked ? `Complete ${lockStatus.orders_remaining} more orders to change vendor` : 'Set as default vendor'}
                                                className="shrink-0"
                                            >
                                                {lockStatus?.is_locked ? (
                                                    <>
                                                        <Lock className="w-4 h-4" />
                                                        <span className="sr-only">Locked</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Star className="w-4 h-4" />
                                                        <span className="sr-only">Set Default</span>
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
                                    className="border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between bg-zinc-900 hover:border-[hsl(var(--primary))]/50 transition-all duration-200 gap-4"
                                >
                                    <div className="flex-1 w-full sm:w-auto">
                                        <div className="flex items-center justify-between sm:block">
                                            <h4 className="font-semibold text-[hsl(var(--foreground))]">
                                                {item.item_name}
                                            </h4>
                                            <p className="text-lg font-semibold text-[hsl(var(--primary))] sm:hidden">
                                                ₹{item.price}
                                            </p>
                                        </div>
                                        <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2 sm:line-clamp-1">
                                            {item.description || 'No description'}
                                        </p>
                                        <p className="hidden sm:block text-lg font-semibold text-[hsl(var(--primary))] mt-2">
                                            ₹{item.price}
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-end w-full sm:w-auto mt-2 sm:mt-0 gap-2">
                                        {quantity > 0 ? (
                                            <div className="flex items-center gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => updateQuantity(item.id, quantity - 1)}
                                                >
                                                    <Minus className="w-4 h-4" />
                                                </Button>
                                                <span className="font-semibold min-w-8 text-center">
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
                                            <Button size="sm" onClick={() => addItem(item, 1)} className="w-full sm:w-auto">
                                                <Plus className="w-4 h-4 mr-1" />
                                                Add
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}

                        {totalItems > 0 && (
                            <div className="sticky bottom-0 -mx-6 -mb-6 p-4 pt-5">
                                {/* Fade gradient above button */}
                                <div className="absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-black/80 to-transparent pointer-events-none" />
                                <Button
                                    className="w-full h-14 rounded-2xl backdrop-blur-xl bg-white/10 border border-white/20 shadow-[0_8px_32px_rgba(16,185,129,0.25)] hover:bg-white/15 hover:shadow-[0_8px_40px_rgba(16,185,129,0.35)] hover:border-white/30 transition-all duration-300 text-white font-semibold text-base active:scale-[0.98]"
                                    onClick={() => {
                                        setShowMenuModal(false);
                                        // Small delay to ensure modal close animation completes
                                        setTimeout(() => {
                                            router.push('/customer/order');
                                        }, 100);
                                    }}
                                >
                                    <ShoppingCart className="w-5 h-5 mr-2.5 text-[hsl(var(--primary))]" />
                                    Proceed to Order ({totalItems} items)
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
            {/* Confirmation Modal */}
            <Modal
                isOpen={showConfirmDefaultModal}
                onClose={() => setShowConfirmDefaultModal(false)}
                title="Set Default Vendor?"
                size="sm"
            >
                <div className="flex flex-col gap-4">
                    <p className="text-[hsl(var(--foreground))]">
                        Are you sure you want to set <span className="font-semibold">{pendingVendor?.business_name}</span> as your default vendor?
                    </p>
                    <p className="text-sm text-[hsl(var(--muted-foreground))]">
                        This will make it easier to order your daily meals from them. You can change this later after completing 21 orders.
                    </p>
                    <div className="flex gap-3 justify-end mt-2">
                        <Button
                            variant="outline"
                            onClick={() => setShowConfirmDefaultModal(false)}
                            className="flex-1 sm:flex-none"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleSetDefault}
                            className="flex-1 sm:flex-none bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/90 text-white"
                        >
                            Confirm
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}