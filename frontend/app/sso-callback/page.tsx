'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuth, useUser, useClerk } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import Link from 'next/link';

/**
 * SSO Callback / Auth Router Page
 * 
 * This page handles redirects after OAuth (e.g., Google Sign-In) and
 * routes users to the correct dashboard based on their role.
 * 
 * Flow:
 * 1. User completes OAuth flow → lands here
 * 2. Wait for Clerk to fully load
 * 3. For OAuth sign-ins: Validate user exists in our backend
 *    - If user doesn't exist → sign them out and redirect to register
 *    - If user exists → continue
 * 4. Sync user to backend (to get/create their role)
 * 5. Redirect to appropriate dashboard based on role
 */
export default function SSOCallbackPage() {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const { user } = useUser();
    const { signOut } = useClerk();
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState('Completing sign-in...');
    const [showRegisterLink, setShowRegisterLink] = useState(false);

    // Prevent double execution
    const hasExecuted = useRef(false);

    useEffect(() => {
        const handleRedirect = async () => {
            // Prevent double execution
            if (hasExecuted.current) return;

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

            // Mark as executed
            hasExecuted.current = true;

            const email = user.emailAddresses[0]?.emailAddress;

            setStatus('Verifying your account...');

            try {
                // Get the JWT token for API calls
                const token = await getToken();
                if (!token) {
                    throw new Error('Failed to get authentication token');
                }

                const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

                // Check if this is an OAuth sign-in (user may not have password)
                // We need to verify the user exists in our backend
                const isOAuthUser = user.externalAccounts && user.externalAccounts.length > 0;
                const hasPassword = user.passwordEnabled;

                // For OAuth users without password, verify they exist in our backend
                if (isOAuthUser && !hasPassword) {
                    try {
                        const checkResponse = await fetch(`${apiUrl}/users/check-exists?email=${encodeURIComponent(email || '')}`, {
                            headers: {
                                'Authorization': `Bearer ${token}`,
                            },
                        });

                        if (checkResponse.ok) {
                            const checkData = await checkResponse.json();

                            if (!checkData.exists) {
                                // User doesn't exist in our backend
                                // This is a new user trying to sign in via OAuth
                                // Sign them out and redirect to register
                                setError('No account found with this email. Please register first to create your account.');
                                setShowRegisterLink(true);

                                // Sign out after a delay to show the message
                                setTimeout(async () => {
                                    await signOut();
                                }, 3000);
                                return;
                            }
                        }
                    } catch (checkErr) {
                        console.warn('Error checking user existence:', checkErr);
                        // Continue anyway - the sync will handle it
                    }
                }

                setStatus('Setting up your account...');

                // Get role from Clerk user metadata (set during sign-up)
                // Default to 'customer' if not set
                const role = (user.unsafeMetadata?.role as string) ||
                    (user.publicMetadata?.role as string) ||
                    'customer';
                const phone = (user.unsafeMetadata?.phone as string) || '';

                // Sync user to backend
                const response = await fetch(`${apiUrl}/users/sync`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        email: email || '',
                        name: `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
                            user.emailAddresses[0]?.emailAddress?.split('@')[0] ||
                            'User',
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
                const isNewUser = syncData?.is_new_user === true;

                // For new users, clear any previous notification dismissal
                // This ensures the notification prompt appears after sign-up
                if (isNewUser && typeof localStorage !== 'undefined') {
                    localStorage.removeItem('notification_prompt_dismissed');
                }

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
    }, [isLoaded, isSignedIn, user, router, getToken, signOut]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A]">
            <div className="text-center space-y-4 max-w-md px-4">
                {error ? (
                    <>
                        <div className="flex justify-center">
                            <div className="p-3 rounded-full bg-red-500/10">
                                <AlertCircle className="w-10 h-10 text-red-400" />
                            </div>
                        </div>
                        <div className="text-red-400 text-lg">{error}</div>
                        {showRegisterLink && (
                            <div className="pt-4 space-y-3">
                                <p className="text-white/50 text-sm">
                                    You need to create an account first before using Google Sign-In.
                                </p>
                                <Link href="/register">
                                    <Button className="bg-emerald-500 hover:bg-emerald-600 text-white">
                                        Create Account
                                    </Button>
                                </Link>
                                <div className="pt-2">
                                    <Link
                                        href="/login"
                                        className="text-sm text-white/40 hover:text-white/60"
                                    >
                                        ← Back to Login
                                    </Link>
                                </div>
                            </div>
                        )}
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
