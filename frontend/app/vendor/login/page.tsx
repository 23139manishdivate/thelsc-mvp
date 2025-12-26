'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { SignInForm } from '@/components/auth';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function VendorLoginPage() {
    const router = useRouter();
    const { isAuthenticated, role, isLoading } = useAuth();

    // Redirect if already authenticated
    useEffect(() => {
        if (!isLoading && isAuthenticated && role) {
            router.push(role === 'vendor' ? '/vendor' : '/customer');
        }
    }, [isAuthenticated, role, isLoading, router]);

    // Show loading while checking auth state
    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
                <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />
            </div>
        );
    }

    // If authenticated, show loading (redirect is happening)
    if (isAuthenticated) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
                <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] px-4 py-12">
            <div className="w-full flex justify-center animate-fade-in">
                <AuthSplitLayout
                    title="Vendor Portal"
                    subtitle="Login to your vendor account"
                    backLink="/"
                    showRightSide={true}
                    rightHeadline={
                        <h2 className="text-3xl md:text-4xl font-bold leading-tight text-white">
                            Cook with <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-amber-400">Passion</span>,<br />
                            Serve with Pride.
                        </h2>
                    }
                    rightDescription="Manage your kitchen, track orders, and grow your culinary business."
                >
                    <SignInForm role="vendor" />

                    {/* Links */}
                    <div className="mt-8 text-center space-y-2">
                        <p className="text-sm text-white/40">
                            Don&apos;t have a vendor account?{' '}
                            <Link href="/register?role=vendor" className="text-emerald-400 font-medium hover:underline hover:text-emerald-300">
                                Register here
                            </Link>
                        </p>
                        <p className="text-sm text-white/40">
                            Are you a customer?{' '}
                            <Link href="/login" className="text-emerald-400 font-medium hover:underline hover:text-emerald-300">
                                Customer Login
                            </Link>
                        </p>
                    </div>
                </AuthSplitLayout>
            </div>
        </div>
    );
}
