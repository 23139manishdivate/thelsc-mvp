'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { User, Mail, Phone, Shield, Calendar } from 'lucide-react';

export default function ProfilePage() {
    const { isAuthenticated, user, role, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        // Only check authentication after loading is complete
        if (!isLoading && !isAuthenticated) {
            router.push('/login');
        }
    }, [isAuthenticated, isLoading, router]);

    if (isLoading) {
        return (
            <Layout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <div className="text-center">
                        <div className="w-16 h-16 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[hsl(var(--muted-foreground))]">Loading...</p>
                    </div>
                </div>
            </Layout>
        );
    }

    if (!isAuthenticated) {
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
            <div className="max-w-3xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Profile
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        View and manage your profile information
                    </p>
                </div>

                <Card className="mb-6">
                    <CardHeader>
                        <div className="flex items-center gap-4">
                            <div className="w-16 h-16 bg-[hsl(var(--primary))] rounded-full flex items-center justify-center">
                                <User className="w-8 h-8 text-white" />
                            </div>
                            <div>
                                <CardTitle className="text-xl">{user?.name || 'User'}</CardTitle>
                                <CardDescription className="flex items-center gap-1 capitalize">
                                    <Shield className="w-3 h-3" />
                                    {role || 'Member'}
                                </CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {/* Email */}
                            <div className="flex items-center gap-3 p-3 bg-[hsl(var(--muted))] rounded-lg">
                                <Mail className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <div>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))] uppercase tracking-wide">
                                        Email
                                    </p>
                                    <p className="text-sm font-medium text-[hsl(var(--foreground))]">
                                        {user?.email || 'Not set'}
                                    </p>
                                </div>
                            </div>

                            {/* Phone */}
                            <div className="flex items-center gap-3 p-3 bg-[hsl(var(--muted))] rounded-lg">
                                <Phone className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <div>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))] uppercase tracking-wide">
                                        Phone
                                    </p>
                                    <p className="text-sm font-medium text-[hsl(var(--foreground))]">
                                        {user?.phone || 'Not set'}
                                    </p>
                                </div>
                            </div>

                            {/* Role */}
                            <div className="flex items-center gap-3 p-3 bg-[hsl(var(--muted))] rounded-lg">
                                <Shield className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <div>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))] uppercase tracking-wide">
                                        Account Type
                                    </p>
                                    <p className="text-sm font-medium text-[hsl(var(--foreground))] capitalize">
                                        {role || 'Member'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Quick Links Card */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Quick Links</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <a
                                href={role === 'vendor' ? '/vendor' : '/customer'}
                                className="flex items-center gap-3 p-3 rounded-lg border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] transition-colors"
                            >
                                <Calendar className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                    Dashboard
                                </span>
                            </a>
                            {role === 'customer' && (
                                <>
                                    <a
                                        href="/customer/orders"
                                        className="flex items-center gap-3 p-3 rounded-lg border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] transition-colors"
                                    >
                                        <Calendar className="w-5 h-5 text-[hsl(var(--primary))]" />
                                        <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                            Orders
                                        </span>
                                    </a>
                                    <a
                                        href="/customer/billing"
                                        className="flex items-center gap-3 p-3 rounded-lg border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] transition-colors"
                                    >
                                        <Calendar className="w-5 h-5 text-[hsl(var(--primary))]" />
                                        <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                            Billing
                                        </span>
                                    </a>
                                </>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </Layout>
    );
}
