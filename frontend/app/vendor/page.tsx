'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Tabs from '@/components/ui/custom-tabs';
import { ChefHat, ClipboardList, DollarSign } from 'lucide-react';
import KitchenProfile from './components/KitchenProfile';
import OrderList from './components/OrderList';
import Analytics from './components/Analytics';
import Billing from './components/Billing';
import Layout from '@/components/Layout';
import { useTranslations } from 'next-intl';

export default function VendorDashboard() {
    const t = useTranslations();
    const { isAuthenticated, role, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        // Only check authentication after loading is complete
        if (!isLoading) {
            if (!isAuthenticated || role !== 'vendor') {
                router.push('/vendor/login');
            }
        }
    }, [isAuthenticated, role, isLoading, router]);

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
        { id: 'billing', label: t('vendor.dashboard.tabs.billing'), icon: <DollarSign className="w-4 h-4" /> },
    ];


    return (
        <Layout>
            <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        {t('vendor.dashboard.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        {t('vendor.dashboard.description')}
                    </p>
                </div>

                <Tabs tabs={tabs}>
                    {(activeTab) => (
                        <>
                            {activeTab === 'kitchen' && <KitchenProfile />}
                            {activeTab === 'orders' && <OrderList />}
                            {activeTab === 'billing' && <Analytics />}
                        </>
                    )}
                </Tabs>
            </div>
        </Layout>
    );
}
