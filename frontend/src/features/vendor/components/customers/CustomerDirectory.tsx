'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import type { VendorCustomerDirectoryItem, Order } from '@/src/types';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

// Import extracted components
import {
    CustomerCard,
    CustomerDetailSheet,
    CustomerFilters,
    CustomerStats,
    type TabType
} from '@/src/features/vendor/components/customers';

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
        setTimeout(() => setSelectedCustomer(null), 300);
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
                    <h2 className="text-3xl font-bold tracking-tight bg-linear-to-r from-white to-white/60 bg-clip-text text-transparent">
                        Customer Directory
                    </h2>
                    <p className="text-muted-foreground/80 text-lg max-w-2xl">
                        View and manage your relationship with every customer who has dined with you.
                    </p>
                </div>

                <CustomerStats customers={customers} />
            </div>

            {/* Controls Bar */}
            <CustomerFilters
                activeTab={activeTab}
                onTabChange={setActiveTab}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
            />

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
                        {searchQuery
                            ? `No results found for "${searchQuery}".`
                            : 'Your customer list will appear here once you receive your first order.'}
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
                        <CustomerCard
                            key={customer.customer_id}
                            customer={customer}
                            onClick={handleCustomerClick}
                            animationDelay={index * 50}
                        />
                    ))}
                </div>
            )}

            {/* Customer Details Sheet */}
            <CustomerDetailSheet
                customer={selectedCustomer}
                orders={customerOrders}
                isOpen={isSheetOpen}
                isLoadingOrders={isLoadingOrders}
                onClose={closeSheet}
            />
        </div>
    );
}
