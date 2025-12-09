'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import NotificationSettings from '@/components/NotificationSettings';
import { User, Mail, Phone, Briefcase } from 'lucide-react';

export default function ProfilePage() {
    const { isAuthenticated, user, role, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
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

    if (!isAuthenticated || !user) {
        return null;
    }

    return (
        <Layout>
            <div className="max-w-3xl mx-auto space-y-6">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        My Profile
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        View and manage your account information
                    </p>
                </div>

                {/* Account Information Card */}
                <Card>
                    <CardHeader>
                        <CardTitle>Account Information</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-6">
                            {/* Name */}
                            <div className="flex items-start gap-4">
                                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                    <User className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Full Name</p>
                                    <p className="text-base font-semibold text-[hsl(var(--foreground))] mt-1">
                                        {user.name || 'Not set'}
                                    </p>
                                </div>
                            </div>

                            {/* Email */}
                            <div className="flex items-start gap-4">
                                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                    <Mail className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Email Address</p>
                                    <p className="text-base font-semibold text-[hsl(var(--foreground))] mt-1">
                                        {user.email}
                                    </p>
                                </div>
                            </div>

                            {/* Phone */}
                            <div className="flex items-start gap-4">
                                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                    <Phone className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Phone Number</p>
                                    <p className="text-base font-semibold text-[hsl(var(--foreground))] mt-1">
                                        {user.phone}
                                    </p>
                                </div>
                            </div>

                            {/* Role */}
                            <div className="flex items-start gap-4">
                                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                    <Briefcase className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Account Type</p>
                                    <p className="text-base font-semibold text-[hsl(var(--foreground))] mt-1 capitalize">
                                        {role}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Notification Settings Card */}
                <NotificationSettings />

                {/* Future Enhancement Note */}
                <div className="p-4 bg-[hsl(var(--muted))] rounded-lg">
                    <p className="text-sm text-[hsl(var(--muted-foreground))] text-center">
                        Profile editing feature coming soon!
                    </p>
                </div>
            </div>
        </Layout>
    );
}
