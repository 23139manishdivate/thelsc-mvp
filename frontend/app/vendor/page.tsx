'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Tabs from '@/components/ui/custom-tabs';
import { ChefHat, ClipboardList, DollarSign, Users } from 'lucide-react';
import KitchenProfile from './components/KitchenProfile';
import OrderList from './components/OrderList';
import Analytics from './components/Analytics';
import Billing from './components/Billing';
import CustomerDirectory from './components/CustomerDirectory';
import Layout from '@/components/Layout';
import { useTranslations } from 'next-intl';

export default function VendorDashboard() {
    const t = useTranslations();
    const { isAuthenticated, role, isLoading } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();

    // Initialize activeTab from URL or default to 'kitchen'
    const getInitialTab = () => {
        const tabParam = searchParams.get('tab');
        const validTabs = ['kitchen', 'orders', 'customers', 'billing'];
        return (tabParam && validTabs.includes(tabParam)) ? tabParam : 'kitchen';
    };

    const [activeTab, setActiveTab] = useState<string>(getInitialTab);

    useEffect(() => {
        // Only check authentication after loading is complete
        if (!isLoading) {
            if (!isAuthenticated) {
                router.push('/vendor/login');
            } else if (role === 'customer') {
                // Customers should be redirected to their dashboard
                router.push('/customer');
            }
        }
    }, [isAuthenticated, role, isLoading, router]);

    // Read tab from URL query parameter and sync when URL changes
    useEffect(() => {
        const tabParam = searchParams.get('tab');
        const validTabs = ['kitchen', 'orders', 'customers', 'billing'];
        const newTab = (tabParam && validTabs.includes(tabParam)) ? tabParam : 'kitchen';

        // Only update if different to avoid unnecessary re-renders
        if (newTab !== activeTab) {
            setActiveTab(newTab);
        }
    }, [searchParams]); // Removed activeTab from dependencies to avoid loop

    // Handle tab change and update URL
    const handleTabChange = (tabId: string) => {
        setActiveTab(tabId);
        // Update URL without causing a full page reload
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tabId);
        router.push(url.pathname + url.search, { scroll: false });
    };

    // Show loading state while authentication is being verified
    if (isLoading) {
        return (
            <Layout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <div className="text-center">
                        <div className="w-16 h-16 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[hsl(var(--muted-foreground))]">{t('common.loading')}</p>
                    </div>
                </div>
            </Layout>
        );
    }

    // Don't render dashboard if not authenticated - the useEffect will handle redirect
    if (!isAuthenticated || role !== 'vendor') {
        return (
            <Layout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <div className="text-center">
                        <div className="w-16 h-16 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[hsl(var(--muted-foreground))]">Redirecting...</p>
                    </div>
                </div>
            </Layout>
        );
    }

    const tabs = [
        { id: 'kitchen', label: t('vendor.dashboard.tabs.kitchen'), icon: <ChefHat className="w-4 h-4" /> },
        { id: 'orders', label: t('vendor.dashboard.tabs.orders'), icon: <ClipboardList className="w-4 h-4" /> },
        { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
        { id: 'billing', label: t('vendor.dashboard.tabs.billing'), icon: <DollarSign className="w-4 h-4" /> },
    ];


    return (
        <Layout>
            <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        {t('vendor.dashboard.title')}
                    </h1>
                    <p className="body text-[hsl(var(--muted-foreground))] tracking-wide-ui mt-1">
                        {t('vendor.dashboard.description')}
                    </p>
                </div>

                <Tabs
                    tabs={tabs}
                    defaultTab={activeTab}
                    onChange={handleTabChange}
                >
                    {(currentTab) => (
                        <>
                            {currentTab === 'kitchen' && <KitchenProfile />}
                            {currentTab === 'orders' && <OrderList />}
                            {currentTab === 'customers' && <CustomerDirectory />}
                            {currentTab === 'billing' && <Analytics />}
                        </>
                    )}
                </Tabs>
            </div>
        </Layout>
    );
}
