'use client';

import { useEffect } from 'react';
import { useClerk } from '@clerk/nextjs';
import { Loader2 } from 'lucide-react';

/**
 * Sign Out Page
 * 
 * This page handles complete sign-out by:
 * 1. Calling Clerk's signOut method
 * 2. Clearing any local storage/session data
 * 3. Redirecting to the home page
 * 
 * Users can navigate to /sign-out to force a complete logout.
 */
export default function SignOutPage() {
    const { signOut } = useClerk();

    useEffect(() => {
        const handleSignOut = async () => {
            try {
                // Clear any local storage/session storage items
                if (typeof window !== 'undefined') {
                    localStorage.clear();
                    sessionStorage.clear();
                }

                // Sign out from Clerk and redirect to home
                await signOut({ redirectUrl: '/' });
            } catch (error) {
                console.error('Error signing out:', error);
                // Force redirect even if signOut fails
                window.location.href = '/';
            }
        };

        handleSignOut();
    }, [signOut]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
            <div className="text-center">
                <Loader2 className="w-12 h-12 animate-spin text-[hsl(var(--primary))] mx-auto mb-4" />
                <h1 className="text-xl font-semibold text-[hsl(var(--foreground))]">
                    Signing you out...
                </h1>
                <p className="text-[hsl(var(--muted-foreground))] mt-2">
                    Please wait while we securely sign you out.
                </p>
            </div>
        </div>
    );
}
