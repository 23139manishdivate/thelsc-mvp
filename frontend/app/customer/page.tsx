'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import VendorDiscovery from './components/VendorDiscovery';
import { useTranslations } from 'next-intl';

export default function CustomerDashboard() {
    const t = useTranslations();
    const { isAuthenticated, role, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        // Only check authentication after loading is complete
        if (!isLoading) {
            if (!isAuthenticated) {
                router.push('/login');
            } else if (role === 'vendor') {
                // Vendors should be redirected to their dashboard
                router.push('/vendor');
            }
        }
    }, [isAuthenticated, role, isLoading, router]);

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
    if (!isAuthenticated || role !== 'customer') {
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

    return (
        <Layout>
            <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        {t('customer.dashboard.title')}
                    </h1>
                    <p className="body text-[hsl(var(--muted-foreground))] tracking-wide-ui mt-1">
                        {t('customer.dashboard.description')}
                    </p>
                </div>

                <VendorDiscovery />
            </div>
        </Layout>
    );
}
