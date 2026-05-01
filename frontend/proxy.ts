import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

/**
 * Clerk Proxy/Middleware for Route Protection (Next.js 16+)
 * 
 * In Next.js 16+, this file is named `proxy.ts` instead of `middleware.ts`.
 * This proxy protects routes based on authentication status.
 * Public routes are accessible to everyone, while protected routes
 * require authentication.
 * 
 * @see https://clerk.com/docs/quickstarts/nextjs
 */

// Define public routes that don't require authentication
const isPublicRoute = createRouteMatcher([
    '/',                        // Landing page
    '/login(.*)',               // Login page and its sub-routes
    '/register(.*)',            // Registration page and its sub-routes
    '/vendor/login(.*)',        // Vendor login page
    '/forgot-password(.*)',     // Password recovery (using Resend)
    '/reset-password(.*)',      // Password reset (using Resend)
    '/sign-out(.*)',            // Sign-out page (for session cleanup)
    '/sso-callback(.*)',        // SSO/OAuth callback (must be public for redirect)
    '/api/webhooks(.*)',        // Webhooks (Clerk, etc.)
    '/offline(.*)',             // Offline page for PWA
]);

const clerkHandler = clerkMiddleware(async (auth, req) => {
    // If the route is not public, protect it (require authentication)
    if (!isPublicRoute(req)) {
        await auth.protect();
    }
});

import { NextRequest, NextFetchEvent } from 'next/server';

export function proxy(req: NextRequest, evt: NextFetchEvent) {
    return clerkHandler(req, evt);
}

export const config = {
    matcher: [
        // Skip Next.js internals and static files
        '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
        // Always run for API routes
        '/(api|trpc)(.*)',
    ],
};
