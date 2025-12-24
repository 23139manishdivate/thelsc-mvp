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
    Filter
} from 'lucide-react';
import { getISTDateString } from '@/lib/dateUtils';

type TabType = 'all' | 'subscribers' | 'guests';

export default function CustomerDirectory() {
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
        loadCustomers();
    }, []);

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
                    customer.customer_phone.includes(query)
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

    return (
        <div className="space-y-6">
            {/* Header & Search */}
            <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Customer Directory</h2>
                    <p className="text-muted-foreground">
                        Manage all your customer relationships in one place
                    </p>
                </div>

                <div className="relative w-full md:w-72">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by name or phone..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 p-1 bg-muted/50 rounded-lg w-fit">
                <Button
                    variant={activeTab === 'all' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setActiveTab('all')}
                    className="text-sm"
                >
                    All Customers
                </Button>
                <Button
                    variant={activeTab === 'subscribers' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setActiveTab('subscribers')}
                    className="text-sm gap-2"
                >
                    <Star className="w-3 h-3 fill-current" />
                    Subscribers
                </Button>
                <Button
                    variant={activeTab === 'guests' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setActiveTab('guests')}
                    className="text-sm"
                >
                    Guests
                </Button>
            </div>

            {/* Customer List */}
            {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <Card key={i} className="h-32 animate-pulse bg-muted/50" />
                    ))}
                </div>
            ) : filteredCustomers.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed rounded-lg">
                    <User className="w-12 h-12 mx-auto text-muted-foreground opacity-50 mb-4" />
                    <h3 className="text-lg font-medium">No customers found</h3>
                    <p className="text-muted-foreground">
                        {searchQuery ? 'Try adjusting your search terms' : 'Customers will appear here once they place an order'}
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredCustomers.map((customer) => (
                        <Card
                            key={customer.customer_id}
                            className="cursor-pointer hover:border-primary/50 transition-all hover:shadow-md group"
                            onClick={() => handleCustomerClick(customer)}
                        >
                            <CardContent className="p-5">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${customer.is_subscriber
                                                ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                                                : 'bg-primary/10 text-primary'
                                            }`}>
                                            {customer.is_subscriber ? (
                                                <Star className="w-5 h-5 fill-current" />
                                            ) : (
                                                <User className="w-5 h-5" />
                                            )}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold truncate max-w-[150px]" title={customer.customer_name}>
                                                {customer.customer_name}
                                            </h3>
                                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Phone className="w-3 h-3" />
                                                {customer.customer_phone}
                                            </p>
                                        </div>
                                    </div>
                                    {customer.is_subscriber && (
                                        <Badge variant="secondary" className="bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-400">
                                            Subscriber
                                        </Badge>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                                    <div>
                                        <p className="text-xs text-muted-foreground mb-1">Total Spend</p>
                                        <p className="font-semibold text-primary">
                                            ₹{Number(customer.total_billing).toLocaleString('en-IN')}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs text-muted-foreground mb-1">Last Order</p>
                                        <p className="text-sm font-medium">
                                            {customer.last_order_date
                                                ? new Date(customer.last_order_date).toLocaleDateString('en-IN', {
                                                    day: 'numeric', month: 'short'
                                                })
                                                : 'Never'
                                            }
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Customer Details Sheet */}
            <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
                <SheetContent className="w-full sm:max-w-xl overflow-y-auto bg-white dark:bg-zinc-950 shadow-2xl border-l">
                    {selectedCustomer && (
                        <div className="space-y-8">
                            <SheetHeader className="space-y-4 pb-6 border-b">
                                <div className="flex items-center gap-5">
                                    <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold shadow-sm ${selectedCustomer.is_subscriber
                                            ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                                            : 'bg-primary/10 text-primary'
                                        }`}>
                                        {selectedCustomer.customer_name.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                        <SheetTitle className="text-2xl font-bold">{selectedCustomer.customer_name}</SheetTitle>
                                        <SheetDescription className="flex items-center gap-2 mt-1 text-base">
                                            <Phone className="w-4 h-4" />
                                            {selectedCustomer.customer_phone}
                                        </SheetDescription>
                                    </div>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-1 bg-muted/30 p-4 rounded-xl text-center border">
                                        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-medium">Lifetime Value</p>
                                        <p className="text-2xl font-bold text-primary">
                                            ₹{Number(selectedCustomer.total_billing).toLocaleString('en-IN')}
                                        </p>
                                    </div>
                                    <div className="flex-1 bg-muted/30 p-4 rounded-xl text-center border">
                                        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-medium">Total Orders</p>
                                        <p className="text-2xl font-bold">
                                            {selectedCustomer.order_count}
                                        </p>
                                    </div>
                                </div>
                            </SheetHeader>

                            <div>
                                <h3 className="font-semibold mb-4 flex items-center gap-2 text-lg">
                                    <Clock className="w-5 h-5 text-muted-foreground" />
                                    Order History
                                </h3>

                                {isLoadingOrders ? (
                                    <div className="space-y-4">
                                        {[1, 2, 3].map((i) => (
                                            <div key={i} className="h-32 bg-muted animate-pulse rounded-xl" />
                                        ))}
                                    </div>
                                ) : customerOrders.length === 0 ? (
                                    <div className="text-center py-12 bg-muted/20 rounded-xl border border-dashed">
                                        <ShoppingBag className="w-10 h-10 mx-auto text-muted-foreground opacity-30 mb-3" />
                                        <p className="text-muted-foreground">No orders found</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {customerOrders.map((order) => (
                                            <div
                                                key={order.id}
                                                className="bg-card border rounded-xl p-5 shadow-sm hover:shadow-md transition-all"
                                            >
                                                <div className="flex justify-between items-start mb-3 pb-3 border-b border-dashed">
                                                    <div>
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <Badge variant={
                                                                order.status === 'delivered' ? 'success' :
                                                                    order.status === 'cancelled_by_vendor' || order.status === 'cancelled_by_customer' ? 'error' :
                                                                        'secondary'
                                                            } className="px-2 py-0.5">
                                                                {order.status.replace(/_/g, ' ').toUpperCase()}
                                                            </Badge>
                                                            <span className="text-xs text-muted-foreground font-mono">
                                                                #{order.id.slice(0, 8)}
                                                            </span>
                                                        </div>
                                                        <p className="text-sm font-medium text-muted-foreground">
                                                            {new Date(order.order_date).toLocaleDateString('en-IN', {
                                                                weekday: 'short',
                                                                day: 'numeric',
                                                                month: 'short',
                                                                year: 'numeric',
                                                                hour: '2-digit',
                                                                minute: '2-digit'
                                                            })}
                                                        </p>
                                                    </div>
                                                    <p className="font-bold text-lg">
                                                        ₹{Number(order.total_amount).toFixed(0)}
                                                    </p>
                                                </div>

                                                <div className="space-y-2">
                                                    {order.items.map((item) => (
                                                        <div key={item.id} className="text-sm flex justify-between items-center">
                                                            <span className="font-medium text-foreground/90">
                                                                <span className="text-muted-foreground mr-2">{item.quantity}x</span>
                                                                {item.item_name}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </div>
    );
}
