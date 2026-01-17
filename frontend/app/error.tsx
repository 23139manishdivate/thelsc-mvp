'use client';

import { useEffect } from 'react';
import Button from '@/components/ui/button';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import Link from 'next/link';

/**
 * Error Boundary Component for Route Segments
 * 
 * This component catches runtime errors in route segments and displays
 * a fallback UI instead of crashing the entire application.
 * 
 * @see https://nextjs.org/docs/app/building-your-application/routing/error-handling
 */
export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Log the error to an error reporting service
        console.error('Application error:', error);
    }, [error]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[hsl(var(--background))] px-4">
            <div className="max-w-md w-full text-center">
                {/* Error Icon */}
                <div className="flex items-center justify-center w-20 h-20 mx-auto mb-6 rounded-full bg-[hsl(var(--destructive))]/10">
                    <AlertTriangle className="w-10 h-10 text-[hsl(var(--destructive))]" />
                </div>

                {/* Error Message */}
                <h1 className="text-2xl text-[hsl(var(--foreground))] mb-2 font-(--font-display)">
                    Something went wrong
                </h1>
                <p className="text-[hsl(var(--muted-foreground))] mb-6">
                    We encountered an unexpected error. Don&apos;t worry, your data is safe.
                </p>

                {/* Error Details (Development Only) */}
                {process.env.NODE_ENV === 'development' && error.message && (
                    <div className="mb-6 p-4 bg-[hsl(var(--muted))] rounded-lg text-left">
                        <p className="text-xs font-mono text-[hsl(var(--muted-foreground))] break-all">
                            {error.message}
                        </p>
                        {error.digest && (
                            <p className="text-xs font-mono text-[hsl(var(--muted-foreground))] mt-2">
                                Digest: {error.digest}
                            </p>
                        )}
                    </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Button
                        onClick={reset}
                        className="gap-2"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Try Again
                    </Button>
                    <Link href="/">
                        <Button variant="outline" className="w-full gap-2">
                            <Home className="w-4 h-4" />
                            Go Home
                        </Button>
                    </Link>
                </div>

                {/* Support Link */}
                <p className="mt-8 text-sm text-[hsl(var(--muted-foreground))]">
                    If this problem persists, please contact{' '}
                    <a
                        href="mailto:support@thelsc.in"
                        className="text-[hsl(var(--primary))] hover:underline"
                    >
                        support@thelsc.in
                    </a>
                </p>
            </div>
        </div>
    );
}
