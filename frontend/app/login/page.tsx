'use client';

import React, { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { SignInForm } from '@/components/auth';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { isAuthenticated, role, isLoading } = useAuth();

    // Redirect to vendor login if role=vendor query param is present
    useEffect(() => {
        const roleParam = searchParams.get('role');
        if (roleParam === 'vendor') {
            router.replace('/vendor/login');
        }
    }, [searchParams, router]);

    // Redirect if already authenticated
    useEffect(() => {
        if (!isLoading && isAuthenticated && role) {
            router.push(role === 'vendor' ? '/vendor' : '/customer');
        }
    }, [isAuthenticated, role, isLoading, router]);

    const isVendor = searchParams.get('role') === 'vendor';

    // Show loading while checking auth state
    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
            </div>
        );
    }

    // If authenticated, show loading (redirect is happening)
    if (isAuthenticated) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] px-4 py-12">
            <div className="animate-fade-in w-full flex justify-center">
                <AuthSplitLayout
                    title={isVendor ? "Vendor Portal" : "Welcome Back"}
                    subtitle={isVendor ? "Sign in to manage your kitchen and orders" : "Sign in to your private account"}
                    backLink="/"
                    showRightSide={true}
                    rightHeadline={
                        <h2 className="text-3xl md:text-5xl font-bold font-display leading-tight text-white tracking-tight drop-shadow-sm">
                            {isVendor ? (
                                <>
                                    Grow your <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-300 animate-pulse-slow">Business</span>,<br />
                                    with TheLSC.
                                </>
                            ) : (
                                <>
                                    Authentic <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-300 animate-pulse-slow">Flavors</span>,<br />
                                    Delivered.
                                </>
                            )}
                        </h2>
                    }
                    rightDescription={isVendor ? "Reach more customers and manage your orders efficiently." : "Experience the warmth of home-cooked meals connected directly from local kitchens to your table."}
                >
                    <SignInForm role={isVendor ? 'vendor' : 'customer'} />

                    {/* Register Link */}
                    <div className="mt-8 text-center space-y-2">
                        <p className="text-sm text-white/40">
                            {t('auth.login.noAccount')}{' '}
                            <Link href={`/register${isVendor ? '?role=vendor' : ''}`} className="text-emerald-400 font-medium hover:underline hover:text-emerald-300">
                                {t('auth.login.registerLink')}
                            </Link>
                        </p>
                        {!isVendor && (
                            <p className="text-sm text-white/40">
                                Are you a chef?{' '}
                                <Link href="/vendor/login" className="text-emerald-400 font-medium hover:underline hover:text-emerald-300">
                                    Sign in as Vendor
                                </Link>
                            </p>
                        )}
                        {isVendor && (
                            <p className="text-sm text-white/40">
                                Looking for food?{' '}
                                <Link href="/login" className="text-emerald-400 font-medium hover:underline hover:text-emerald-300">
                                    Sign in as Customer
                                </Link>
                            </p>
                        )}
                    </div>
                </AuthSplitLayout>
            </div>
        </div>
    );
}
