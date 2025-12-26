import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

// Define public routes (accessible without authentication)
const isPublicRoute = createRouteMatcher([
    '/',
    '/login(.*)',
    '/register(.*)',
    '/vendor/login(.*)',
    '/forgot-password(.*)',
    '/reset-password(.*)',
    '/sso-callback(.*)',
    '/sign-out(.*)',
    '/api/webhooks(.*)',
]);

// Define role-specific routes
const isCustomerRoute = createRouteMatcher(['/customer(.*)']);
const isVendorRoute = createRouteMatcher(['/vendor(.*)']);

export default clerkMiddleware(async (auth, req) => {
    const { userId, sessionClaims } = await auth();

    // Allow public routes
    if (isPublicRoute(req)) {
        return NextResponse.next();
    }

    // Redirect unauthenticated users to login
    if (!userId) {
        const loginUrl = new URL('/login', req.url);
        loginUrl.searchParams.set('redirect_url', req.nextUrl.pathname);
        return NextResponse.redirect(loginUrl);
    }

    // At this point, user is authenticated
    // Role-based access is handled by the sso-callback page after user sync
    // For additional security, you can check roles from session claims here

    return NextResponse.next();
});

export const config = {
    matcher: [
        // Skip Next.js internals and all static files
        '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
        // Always run for API routes
        '/(api|trpc)(.*)',
    ],
};
