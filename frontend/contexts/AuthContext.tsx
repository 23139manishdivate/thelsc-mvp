'use client';

import React, { createContext, useContext, ReactNode, useCallback, useMemo, useEffect, useState, useRef } from 'react';
import { useUser, useAuth as useClerkAuth, useClerk } from '@clerk/nextjs';
import type { User } from '@/lib/types';
import { setTokenGetter, clearTokenGetter, api } from '@/lib/api';

/**
 * AuthContext using Clerk for authentication
 * 
 * This context provides a clean interface for authentication state
 * that wraps Clerk's hooks. It maintains backward compatibility with
 * the existing API while leveraging Clerk for the heavy lifting.
 * 
 * After Clerk authentication, it automatically syncs the user to the
 * local backend database via the /users/sync endpoint.
 */

interface AuthContextType {
    /** Current authenticated user (null if not authenticated) */
    user: User | null;
    /** User's role from Clerk metadata */
    role: 'vendor' | 'customer' | null;
    /** Whether authentication state is still loading */
    isLoading: boolean;
    /** Whether user is authenticated */
    isAuthenticated: boolean;
    /** Whether the user is synced to backend */
    isSynced: boolean;
    /** Log out the current user */
    logout: () => Promise<void>;
    /** Get the current session token for API calls */
    getToken: () => Promise<string | null>;
    /** Manually trigger user sync (usually automatic) */
    syncUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    // Clerk hooks
    const { user: clerkUser, isLoaded: isUserLoaded } = useUser();
    const { getToken: clerkGetToken, isLoaded: isAuthLoaded } = useClerkAuth();
    const { signOut } = useClerk();

    // Backend sync state
    const [isSynced, setIsSynced] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const syncAttempted = useRef(false);

    // Extract role from Clerk user metadata
    // Role can be in publicMetadata (preferred) or unsafeMetadata (during sign-up)
    const role = useMemo(() => {
        if (!clerkUser) return null;

        // First check publicMetadata (set by backend/webhook after sign-up)
        const publicRole = clerkUser.publicMetadata?.role as string | undefined;
        if (publicRole === 'vendor' || publicRole === 'customer') {
            return publicRole;
        }

        // Fallback to unsafeMetadata (set during sign-up, before backend sync)
        const unsafeRole = clerkUser.unsafeMetadata?.role as string | undefined;
        if (unsafeRole === 'vendor' || unsafeRole === 'customer') {
            return unsafeRole;
        }

        return null;
    }, [clerkUser]);

    // Get session token for API calls
    const getToken = useCallback(async (): Promise<string | null> => {
        try {
            return await clerkGetToken();
        } catch (error) {
            console.error('Error getting token:', error);
            return null;
        }
    }, [clerkGetToken]);

    // Sync user to backend
    const syncUser = useCallback(async () => {
        if (!clerkUser || isSyncing) return;

        const email = clerkUser.primaryEmailAddress?.emailAddress;
        if (!email) {
            console.warn('Cannot sync user: no email address');
            // Still allow user to proceed - they can use the app
            setIsSynced(true);
            return;
        }

        // Verify we can get a token before attempting sync
        // This prevents 422 errors from missing Authorization header
        let token: string | null = null;
        try {
            token = await clerkGetToken();
        } catch (error) {
            console.warn('Cannot sync user: failed to get token', error);
            // Still allow user to proceed
            setIsSynced(true);
            return;
        }

        if (!token) {
            console.warn('Cannot sync user: no token available yet');
            // Still allow user to proceed
            setIsSynced(true);
            return;
        }

        // Get role from metadata
        const userRole = (clerkUser.publicMetadata?.role as string)
            || (clerkUser.unsafeMetadata?.role as string)
            || 'customer';

        // Get name from various sources
        const name = clerkUser.fullName
            || clerkUser.firstName
            || (clerkUser.unsafeMetadata?.name as string)
            || email.split('@')[0]
            || 'User';

        // Get phone from unsafeMetadata (set during sign-up) or primaryPhoneNumber
        const phone = (clerkUser.unsafeMetadata?.phone as string)
            || clerkUser.primaryPhoneNumber?.phoneNumber
            || undefined;

        setIsSyncing(true);

        try {
            await api.users.sync({
                email,
                name,
                role: userRole as 'customer' | 'vendor',
                phone,
            });

            setIsSynced(true);
            console.log('User synced to backend successfully');
        } catch (error: unknown) {
            // Check if it's an axios error with response
            const axiosError = error as { response?: { status?: number; data?: { detail?: string } }; message?: string };

            // If user already exists, that's fine - they're synced
            if (axiosError.response?.status === 400 &&
                axiosError.response.data?.detail?.includes('already registered')) {
                setIsSynced(true);
                console.log('User already exists in backend');
            } else if (axiosError.response?.status === 422) {
                // Validation error - likely missing auth header
                // Allow user to proceed, sync will retry on next page load
                console.warn('Sync validation error, will retry on next load');
                syncAttempted.current = false; // Allow retry
                setIsSynced(true); // Allow user to proceed so they're not stuck on loading
            } else {
                console.error('Failed to sync user to backend:', error);
                // Don't block the user - they can still use the app
                // The sync will be retried on next page load
                setIsSynced(true); // Allow them to proceed
            }
        } finally {
            setIsSyncing(false);
        }
    }, [clerkUser, isSyncing, clerkGetToken]);

    // Set up the token getter for the API client when authenticated
    useEffect(() => {
        if (isAuthLoaded && clerkUser) {
            setTokenGetter(getToken);
        } else if (isAuthLoaded && !clerkUser) {
            clearTokenGetter();
            setIsSynced(false);
            syncAttempted.current = false;
        }
    }, [isAuthLoaded, clerkUser, getToken]);

    // Automatically sync user to backend after Clerk authentication
    useEffect(() => {
        // Only sync once per session and when we have the required data
        if (
            isAuthLoaded &&
            isUserLoaded &&
            clerkUser &&
            !isSynced &&
            !isSyncing &&
            !syncAttempted.current
        ) {
            syncAttempted.current = true;
            syncUser();
        }
    }, [isAuthLoaded, isUserLoaded, clerkUser, isSynced, isSyncing, syncUser]);

    // Logout function
    const logout = useCallback(async () => {
        // Clear our internal state
        clearTokenGetter();
        setIsSynced(false);
        syncAttempted.current = false;

        // Clear all browser storage to ensure complete logout
        if (typeof window !== 'undefined') {
            try {
                localStorage.clear();
                sessionStorage.clear();
            } catch (e) {
                console.warn('Could not clear storage:', e);
            }
        }

        // Sign out from Clerk and redirect to home page
        // This clears the Clerk session cookies
        await signOut({ redirectUrl: '/' });
    }, [signOut]);

    // Loading state - only wait for Clerk hooks to load
    // Do NOT block on backend sync - it happens in background
    const isLoading = !isUserLoaded || !isAuthLoaded;

    // Transform Clerk user to our User type
    const user = useMemo((): User | null => {
        if (!clerkUser) return null;

        // Get the name from various sources
        const name = clerkUser.fullName
            || clerkUser.firstName
            || (clerkUser.unsafeMetadata?.name as string)
            || 'User';

        // Get phone from unsafeMetadata (where we store it during sign-up) or primaryPhoneNumber
        const phone = (clerkUser.unsafeMetadata?.phone as string)
            || clerkUser.primaryPhoneNumber?.phoneNumber
            || '';

        return {
            id: clerkUser.id,
            email: clerkUser.primaryEmailAddress?.emailAddress || '',
            phone,
            role: role || 'customer', // Default to customer if role not set
            name,
        };
    }, [clerkUser, role]);

    // Context value
    const value = useMemo((): AuthContextType => ({
        user,
        role,
        isLoading,
        isAuthenticated: !!clerkUser,
        isSynced,
        logout,
        getToken,
        syncUser,
    }), [user, role, isLoading, clerkUser, isSynced, logout, getToken, syncUser]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

/**
 * Hook to access authentication context
 * @throws Error if used outside of AuthProvider
 */
export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
