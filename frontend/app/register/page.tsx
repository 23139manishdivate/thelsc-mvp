'use client';

import React, { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { SignUpForm } from '@/components/auth';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function RegisterPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { isAuthenticated, role, isLoading } = useAuth();

    // Get role from URL query parameter
    const roleParam = searchParams.get('role');
    const defaultRole = roleParam === 'vendor' ? 'vendor' : undefined;

    // Redirect if already authenticated
    useEffect(() => {
        if (!isLoading && isAuthenticated && role) {
            router.push(role === 'vendor' ? '/vendor' : '/customer');
        }
    }, [isAuthenticated, role, isLoading, router]);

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
                    title="Join TheLSC"
                    subtitle="Create your account to get started"
                    backLink="/"
                    rightHeadline={
                        <h2 className="text-3xl md:text-5xl font-bold font-display leading-tight text-white tracking-tight drop-shadow-sm">
                            {defaultRole === 'vendor' ? (
                                <>
                                    Join our <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-300 animate-pulse-slow">Chefs</span>,<br />
                                    Share your Passion.
                                </>
                            ) : (
                                <>
                                    Join the <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-300 animate-pulse-slow">Community</span>,<br />
                                    Start your Journey.
                                </>
                            )}
                        </h2>
                    }
                    rightDescription={defaultRole === 'vendor' ? "Register your kitchen and start selling today." : "Create your account to explore authentic home-cooked meals."}
                >
                    <SignUpForm defaultRole={defaultRole} />

                    {/* Login Link */}
                    <div className="mt-8 text-center">
                        <p className="text-sm text-white/40">
                            Already have an account?{' '}
                            <Link
                                href="/login"
                                className="text-emerald-400 font-medium hover:underline hover:text-emerald-300"
                            >
                                Login here
                            </Link>
                        </p>
                    </div>
                </AuthSplitLayout>
            </div>
        </div>
    );
}
