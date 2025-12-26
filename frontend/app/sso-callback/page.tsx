'use client';

import { useEffect, useState } from 'react';
import { useAuth, useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

/**
 * SSO Callback / Auth Router Page
 * 
 * This page handles redirects after OAuth (e.g., Google Sign-In) and
 * routes users to the correct dashboard based on their role.
 * 
 * Flow:
 * 1. User completes OAuth flow → lands here
 * 2. Wait for Clerk to fully load
 * 3. Sync user to backend (to get/create their role)
 * 4. Redirect to appropriate dashboard based on role
 */
export default function SSOCallbackPage() {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const { user } = useUser();
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState('Completing sign-in...');

    useEffect(() => {
        const handleRedirect = async () => {
            // Wait for Clerk to fully load
            if (!isLoaded) {
                return;
            }

            // If not signed in, redirect to login
            if (!isSignedIn) {
                router.push('/login');
                return;
            }

            // Wait for user data to be available
            if (!user) {
                return;
            }

            setStatus('Setting up your account...');

            try {
                // Get the JWT token for API calls
                const token = await getToken();
                if (!token) {
                    throw new Error('Failed to get authentication token');
                }

                // Get role from Clerk user metadata (set during sign-up)
                // Default to 'customer' if not set (for Google OAuth users who didn't 
                // go through role selection)
                const role = (user.unsafeMetadata?.role as string) || 'customer';
                const phone = (user.unsafeMetadata?.phone as string) || '';

                // Sync user to backend
                const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
                const response = await fetch(`${apiUrl}/users/sync`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        email: user.emailAddresses[0]?.emailAddress || '',
                        name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.emailAddresses[0]?.emailAddress?.split('@')[0] || 'User',
                        role: role,
                        phone: phone,
                    }),
                });

                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({}));
                    console.error('User sync failed:', errorData);
                    // Continue anyway - user can still access their dashboard
                }

                const syncData = await response.json().catch(() => null);

                // Determine redirect based on role
                // Priority: backend role (from sync) > Clerk metadata > default to customer
                const userRole = syncData?.role || role || 'customer';

                setStatus(`Welcome! Redirecting to your ${userRole} dashboard...`);

                // Small delay for better UX
                await new Promise(resolve => setTimeout(resolve, 500));

                // Redirect to appropriate dashboard
                if (userRole === 'vendor') {
                    router.push('/vendor');
                } else {
                    router.push('/customer');
                }

            } catch (err) {
                console.error('SSO callback error:', err);
                setError('Something went wrong. Redirecting to home page...');

                // On error, redirect to home after a short delay
                setTimeout(() => {
                    router.push('/');
                }, 2000);
            }
        };

        handleRedirect();
    }, [isLoaded, isSignedIn, user, router, getToken]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A]">
            <div className="text-center space-y-4">
                {error ? (
                    <>
                        <div className="text-red-400 text-lg">{error}</div>
                    </>
                ) : (
                    <>
                        <Loader2 className="w-10 h-10 animate-spin text-emerald-500 mx-auto" />
                        <p className="text-white/70 text-lg">{status}</p>
                    </>
                )}
            </div>
        </div>
    );
}
