'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuth, useUser, useClerk } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, UserPlus, ArrowLeft } from 'lucide-react';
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
 *    - If user doesn't exist → sign them out and show clear error with registration CTA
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
                                // User doesn't exist in our backend — sign out immediately
                                // and show a persistent error with clear next steps
                                setError('This Google account is not yet registered. Please create an account first before using Google Sign-In.');
                                setShowRegisterLink(true);

                                // Sign out immediately so there's no dangling auth state
                                try {
                                    await signOut();
                                } catch (signOutErr) {
                                    console.warn('Sign out during unregistered redirect:', signOutErr);
                                }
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
                const userRole = syncData?.role || role || 'customer';
                const isNewUser = syncData?.is_new_user === true;

                // For new users, clear any previous notification dismissal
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
                setError('Something went wrong during sign-in. Please try again.');

                // On error, show persistent error with back to login link
                setShowRegisterLink(true);
            }
        };

        handleRedirect();
    }, [isLoaded, isSignedIn, user, router, getToken, signOut]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A]">
            <div className="text-center space-y-6 max-w-md px-6">
                {error ? (
                    <>
                        <div className="flex justify-center">
                            <div className="p-4 rounded-full bg-red-500/10 ring-1 ring-red-500/20">
                                <AlertCircle className="w-10 h-10 text-red-400" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <h2 className="text-xl font-semibold text-white">Sign-in Failed</h2>
                            <p className="text-red-400/90 text-sm leading-relaxed">{error}</p>
                        </div>

                        {showRegisterLink && (
                            <div className="pt-2 space-y-3">
                                <p className="text-white/40 text-xs">
                                    You need to create an account with your email and phone number first. After that, you can use Google Sign-In.
                                </p>
                                <Link href="/register" className="block">
                                    <Button className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/20">
                                        <UserPlus className="w-4 h-4 mr-2" />
                                        Create Account
                                    </Button>
                                </Link>
                                <Link
                                    href="/login"
                                    className="flex items-center justify-center gap-1.5 text-sm text-white/40 hover:text-white/60 transition-colors py-2"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Back to Sign In
                                </Link>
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
