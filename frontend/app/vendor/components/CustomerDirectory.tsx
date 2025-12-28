'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import type { VendorCustomerDirectoryItem, Order } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import {
    Search,
    User,
    Phone,
    Calendar,
    ShoppingBag,
    Star,
    Clock,
    IndianRupee,
    Filter,
    Check,
    X
} from 'lucide-react';
import { getISTDateString } from '@/lib/dateUtils';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

type TabType = 'all' | 'subscribers' | 'guests';

export default function CustomerDirectory() {
    const { isSynced } = useAuth();
    const [customers, setCustomers] = useState<VendorCustomerDirectoryItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState<TabType>('all');

    // Selected Customer State
    const [selectedCustomer, setSelectedCustomer] = useState<VendorCustomerDirectoryItem | null>(null);
    const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
    const [isLoadingOrders, setIsLoadingOrders] = useState(false);
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    useEffect(() => {
        if (isSynced) {
            loadCustomers();
        }
    }, [isSynced]);

    useEffect(() => {
        if (selectedCustomer) {
            loadCustomerOrders(selectedCustomer.customer_id);
            setIsSheetOpen(true);
        }
    }, [selectedCustomer]);

    const loadCustomers = async () => {
        setIsLoading(true);
        try {
            const data = await api.vendor.getCustomerDirectory();
            setCustomers(data);
        } catch (error) {
            console.error('Error loading customer directory:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const loadCustomerOrders = async (customerId: string) => {
        setIsLoadingOrders(true);
        try {
            const data = await api.vendor.getCustomerOrders(customerId);
            setCustomerOrders(data);
        } catch (error) {
            console.error('Error loading customer orders:', error);
        } finally {
            setIsLoadingOrders(false);
        }
    };

    const filteredCustomers = useMemo(() => {
        return customers.filter(customer => {
            // Filter by Tab
            if (activeTab === 'subscribers' && !customer.is_subscriber) return false;
            if (activeTab === 'guests' && customer.is_subscriber) return false;

            // Filter by Search
            if (searchQuery) {
                const query = searchQuery.toLowerCase();
                return (
                    customer.customer_name.toLowerCase().includes(query) ||
                    (customer.customer_phone && customer.customer_phone.includes(query))
                );
            }

            return true;
        });
    }, [customers, activeTab, searchQuery]);

    const handleCustomerClick = (customer: VendorCustomerDirectoryItem) => {
        setSelectedCustomer(customer);
    };

    const closeSheet = () => {
        setIsSheetOpen(false);
        setTimeout(() => setSelectedCustomer(null), 300); // Clear after animation
    };

    // Wait for auth to be ready
    if (!isSynced) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="text-muted-foreground">Loading...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 md:space-y-8 animate-fade-in max-w-7xl mx-auto">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row gap-4 md:gap-6 justify-between items-end">
                <div className="space-y-2">
                    <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
                        Customer Directory
                    </h2>
                    <p className="text-muted-foreground/80 text-lg max-w-2xl">
                        View and manage your relationship with every customer who has dined with you.
                    </p>
                </div>

                {/* Quick Stats Summary */}
                <div className="grid grid-cols-2 gap-4 w-full md:w-auto md:flex">
                    <div className="bg-gradient-to-br from-[hsl(var(--muted))/0.5] to-[hsl(var(--background))] border border-white/10 px-4 md:px-6 py-3 rounded-xl text-center shadow-sm flex-1">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold mb-1">Total Customers</p>
                        <p className="text-2xl font-bold text-foreground">{customers.length}</p>
                    </div>
                    <div className="bg-gradient-to-br from-amber-500/10 to-transparent border border-amber-500/20 px-4 md:px-6 py-3 rounded-xl text-center shadow-sm relative overflow-hidden flex-1">
                        <div className="absolute top-0 right-0 w-8 h-8 bg-amber-500/20 blur-xl rounded-full" />
                        <p className="text-[10px] text-amber-500 uppercase tracking-widest font-bold mb-1">Subscribers</p>
                        <p className="text-2xl font-bold text-amber-400">
                            {customers.filter(c => c.is_subscriber).length}
                        </p>
                    </div>
                </div>
            </div>

            {/* Controls Bar */}
            <div className="bg-zinc-900/50 backdrop-blur-md border border-white/10 p-1.5 rounded-2xl flex flex-col md:flex-row gap-4 items-center shadow-2xl">
                {/* Custom Tab Switcher */}
                {/* Custom Tab Switcher */}
                <div className="grid grid-cols-3 md:flex bg-black/40 p-1 rounded-xl w-full md:w-auto h-auto md:min-h-[44px] gap-1">
                    {[
                        { id: 'all', label: 'All Customers', icon: User },
                        { id: 'subscribers', label: 'Subscribers', icon: Star },
                        { id: 'guests', label: 'Guests', icon: User }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as TabType)}
                            className={cn(
                                "flex items-center justify-center gap-1.5 sm:gap-2 px-2 md:px-5 py-2 md:py-1.5 rounded-lg text-[10px] sm:text-xs md:text-sm font-medium transition-all duration-300 w-full md:w-auto whitespace-nowrap",
                                activeTab === tab.id
                                    ? "bg-primary text-white shadow-lg shadow-primary/25"
                                    : "text-muted-foreground hover:text-white hover:bg-white/5"
                            )}
                        >
                            <tab.icon className={cn("w-3 h-3 md:w-4 md:h-4", activeTab === tab.id ? "fill-current" : "")} />
                            <span className="truncate">{tab.label}</span>
                        </button>
                    ))}
                </div>

                <div className="h-6 w-px bg-white/10 hidden md:block" />

                {/* Search Bar */}
                <div className="relative flex-1 w-full group">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <input
                        placeholder="Search by name or phone number..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-black/20 border border-white/5 hover:border-white/10 focus:border-primary/50 text-white placeholder:text-muted-foreground/50 rounded-xl py-2.5 pl-11 pr-4 text-sm outline-none transition-all duration-300 focus:ring-4 focus:ring-primary/10"
                    />
                </div>
            </div>

            {/* Customer Grid */}
            {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[...Array(6)].map((_, i) => (
                        <div key={i} className="h-48 bg-zinc-900/50 border border-white/5 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : filteredCustomers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-white/10 rounded-3xl bg-zinc-900/20">
                    <div className="bg-zinc-900 h-16 w-16 rounded-full flex items-center justify-center mb-4 ring-1 ring-white/10">
                        <Search className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <h3 className="text-xl font-medium text-white mb-2">No customers found</h3>
                    <p className="text-muted-foreground max-w-sm">
                        {searchQuery ? `No results found for "${searchQuery}".` : 'Your customer list will appear here once you receive your first order.'}
                    </p>
                    {searchQuery && (
                        <Button
                            variant="link"
                            onClick={() => setSearchQuery('')}
                            className="mt-4 text-primary hover:text-primary/80"
                        >
                            Clear search
                        </Button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredCustomers.map((customer, index) => (
                        <div
                            key={customer.customer_id}
                            style={{ animationDelay: `${index * 50}ms` }}
                            onClick={() => handleCustomerClick(customer)}
                            className="
                                group relative overflow-hidden bg-gradient-to-br from-zinc-900 to-black border border-zinc-800 rounded-xl p-5 md:p-6
                                hover:border-zinc-700 hover:shadow-lg hover:-translate-y-0.5
                                transition-all duration-300 cursor-pointer animate-fade-in flex flex-col justify-between
                            "
                        >
                            <div className="relative z-10">
                                <div className="flex justify-between items-start mb-6">
                                    <div className="flex items-center gap-4">
                                        {/* Avatar */}
                                        <div className={`
                                            w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold shadow-sm
                                            ${customer.is_subscriber
                                                ? 'bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/20'
                                                : 'bg-zinc-800 text-zinc-300 ring-1 ring-zinc-700/50'
                                            }
                                        `}>
                                            {customer.is_subscriber ? <Star className="w-5 h-5 fill-current" /> : customer.customer_name.charAt(0).toUpperCase()}
                                        </div>

                                        <div>
                                            <h3 className="font-semibold text-base text-zinc-100 transition-colors line-clamp-1 mb-0.5">
                                                {customer.customer_name}
                                            </h3>
                                            <p className="text-sm text-zinc-400 gap-1.5 flex items-center">
                                                <Phone className="w-3.5 h-3.5" />
                                                {customer.customer_phone || 'No Phone'}
                                            </p>
                                        </div>
                                    </div>

                                    {customer.is_subscriber && (
                                        <div className="bg-amber-500/10 text-amber-500 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider border border-amber-500/20">
                                            Sub
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-between py-4 border-t border-zinc-800/60">
                                    <div className="flex-1 pr-4 border-r border-zinc-800/60">
                                        <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1">Total Spend</p>
                                        <p className="text-lg font-bold text-zinc-100 tabular-nums">
                                            ₹{Number(customer.total_billing).toLocaleString('en-IN')}
                                        </p>
                                    </div>
                                    <div className="flex-1 pl-4 text-right">
                                        <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1">Last Order</p>
                                        <p className="text-sm font-medium text-zinc-300">
                                            {customer.last_order_date
                                                ? new Date(customer.last_order_date).toLocaleDateString('en-IN', {
                                                    day: 'numeric', month: 'short'
                                                })
                                                : 'Never'
                                            }
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="relative z-10 pt-2 flex items-center justify-between text-xs font-medium text-zinc-500 transition-colors">
                                <span>{customer.order_count} Orders total</span>
                                <span className="flex items-center gap-1 group-hover:text-zinc-300 transition-colors">View History <span className="text-base leading-none">→</span></span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Customer Details Sheet - Clean & Compact */}
            <Sheet open={isSheetOpen} onOpenChange={closeSheet}>
                <SheetContent className="w-full sm:max-w-xl border-l border-white/10 bg-[#09090b] text-white p-0 sm:p-0 overflow-hidden flex flex-col h-full shadow-2xl">
                    {selectedCustomer && (
                        <>
                            <div className="relative bg-[#09090b] border-b border-white/10 p-5 md:p-6 z-10">
                                {/* Close Button */}
                                <button
                                    onClick={closeSheet}
                                    className="absolute top-2 right-2 md:top-4 md:right-4 p-2 text-zinc-400 hover:text-white bg-black/20 hover:bg-white/10 rounded-full transition-colors z-50 backdrop-blur-sm border border-white/5"
                                >
                                    <X className="w-4 h-4" />
                                </button>

                                {/* Ambient Background */}
                                <div className={`absolute inset-0 opacity-10 ${selectedCustomer.is_subscriber ? 'bg-amber-500' : 'bg-primary'}`} style={{ filter: 'blur(60px)' }} />

                                <div className="relative z-20 flex items-start justify-between gap-5">
                                    <div className="flex items-center gap-5">
                                        <div className={`
                                            w-14 h-14 rounded-xl flex items-center justify-center text-xl font-bold shadow-2xl
                                            ${selectedCustomer.is_subscriber
                                                ? 'bg-gradient-to-br from-amber-400 to-orange-600 text-white'
                                                : 'bg-gradient-to-br from-emerald-500 to-teal-700 text-white'
                                            }
                                        `}>
                                            {selectedCustomer.customer_name.charAt(0).toUpperCase()}
                                        </div>
                                        <div className="pt-0.5">
                                            {/* Fix: Use SheetTitle for accessibility */}
                                            <SheetTitle className="text-xl font-bold text-white mb-0.5">
                                                {selectedCustomer.customer_name}
                                            </SheetTitle>
                                            <p className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
                                                <Phone className="w-3.5 h-3.5" />
                                                {selectedCustomer.customer_phone || 'No Phone Registered'}
                                            </p>

                                        </div>
                                    </div>

                                    {selectedCustomer.is_subscriber && (
                                        <div className="flex items-center gap-1.5 bg-amber-500/10 text-amber-500 px-2.5 py-1 rounded-full text-[10px] font-bold border border-amber-500/20 whitespace-nowrap">
                                            <Star className="w-3 h-3 fill-current" />
                                            SUBSCRIBER
                                        </div>
                                    )}
                                </div>

                                {/* Key Metrics Cards - Compact */}
                                <div className="grid grid-cols-2 gap-3 mt-6">
                                    <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <div className="p-1.5 rounded-md bg-emerald-500/20 text-emerald-500">
                                                <IndianRupee className="w-3.5 h-3.5" />
                                            </div>
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Value</span>
                                        </div>
                                        <p className="text-xl font-bold text-white tabular-nums tracking-tight">
                                            ₹{Number(selectedCustomer.total_billing).toLocaleString('en-IN')}
                                        </p>
                                    </div>
                                    <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <div className="p-1.5 rounded-md bg-blue-500/20 text-blue-500">
                                                <ShoppingBag className="w-3.5 h-3.5" />
                                            </div>
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Orders</span>
                                        </div>
                                        <p className="text-xl font-bold text-white tabular-nums tracking-tight">
                                            {selectedCustomer.order_count}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Scrollable Order History Area */}
                            <div className="flex-1 overflow-y-auto p-5 md:p-6 bg-[#09090b]">
                                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-2 ml-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    Recent Activity
                                </h3>

                                {isLoadingOrders ? (
                                    <div className="space-y-3">
                                        {[1, 2, 3].map((i) => (
                                            <div key={i} className="h-20 bg-zinc-900 border border-zinc-800 rounded-xl animate-pulse" />
                                        ))}
                                    </div>
                                ) : customerOrders.length === 0 ? (
                                    <div className="text-center py-20 border border-dashed border-zinc-800 rounded-2xl bg-zinc-900/30">
                                        <div className="bg-zinc-800 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3">
                                            <ShoppingBag className="w-6 h-6 text-zinc-500" />
                                        </div>
                                        <p className="text-zinc-400 font-medium text-sm">No order history available</p>
                                    </div>
                                ) : (
                                    <div className="relative space-y-4 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-zinc-800">
                                        {customerOrders.map((order) => (
                                            <div key={order.id} className="relative pl-8 group">
                                                {/* Timeline Dot */}
                                                <div className={`
                                                    absolute left-0 top-3 w-8 h-8 rounded-full border-4 border-[#09090b] flex items-center justify-center z-10
                                                    ${order.status === 'delivered' ? 'bg-emerald-500 text-white' : 'bg-zinc-700 text-zinc-400'}
                                                `}>
                                                    {order.status === 'delivered' ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                                </div>

                                                <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-3 md:p-4 hover:border-zinc-700 hover:bg-zinc-900 transition-all shadow-sm">
                                                    <div className="flex justify-between items-start mb-3 pb-3 border-b border-zinc-800/50">
                                                        <div>
                                                            <div className="flex items-center gap-2.5 mb-1">
                                                                <span className={`
                                                                    text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded
                                                                    ${order.status === 'delivered' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                                                        order.status.includes('cancel') ? 'bg-red-500/10 text-red-500 border border-red-500/20' :
                                                                            'bg-blue-500/10 text-blue-500 border border-blue-500/20'}
                                                                `}>
                                                                    {order.status.replace(/_/g, ' ')}
                                                                </span>
                                                                <span className="text-zinc-500 font-mono text-[10px]">#{order.id.slice(0, 8)}</span>
                                                            </div>
                                                            <p className="text-xs text-zinc-400 font-medium ml-0.5">
                                                                {new Date(order.order_date).toLocaleDateString('en-IN', {
                                                                    weekday: 'long',
                                                                    year: 'numeric',
                                                                    month: 'short',
                                                                    day: 'numeric'
                                                                })}
                                                            </p>
                                                        </div>
                                                        <p className="text-base font-bold text-white tabular-nums">
                                                            ₹{Number(order.total_amount).toFixed(0)}
                                                        </p>
                                                    </div>

                                                    <div className="space-y-1.5">
                                                        {order.items.map((item) => (
                                                            <div key={item.id} className="text-xs flex justify-between items-center py-0.5">
                                                                <span className="text-zinc-300 font-medium flex items-center gap-2">
                                                                    <span className="bg-zinc-800 text-zinc-400 text-[9px] font-bold px-1.5 py-0.5 rounded ml-1 min-w-[20px] text-center">{item.quantity}x</span>
                                                                    {item.item_name}
                                                                </span>
                                                                <span className="text-zinc-500 tabular-nums">₹{Number(item.price_at_time) * item.quantity}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </SheetContent>
            </Sheet>
        </div>
    );
}
