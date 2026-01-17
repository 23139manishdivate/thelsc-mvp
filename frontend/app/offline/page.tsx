'use client';

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))] flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-6">
        {/* Icon/Illustration */}
        <div className="flex justify-center">
          <div className="w-24 h-24 rounded-full bg-linear-to-br from-emerald-500 to-amber-500 flex items-center justify-center">
            <svg
              className="w-12 h-12 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414"
              />
            </svg>
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-display">
          You&apos;re Offline
        </h1>

        {/* Description */}
        <p className="text-lg text-[hsl(var(--muted-foreground))]">
          It looks like you&apos;ve lost your internet connection. Don&apos;t worry, you can still browse
          previously visited pages.
        </p>

        {/* Action Button */}
        <div className="pt-4">
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center rounded-lg bg-linear-to-r from-emerald-500 to-amber-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:shadow-xl hover:scale-105 active:scale-95"
          >
            Try Again
          </button>
        </div>

        {/* Additional Info */}
        <p className="text-sm text-[hsl(var(--muted-foreground))] pt-4">
          Check your network connection and try refreshing the page.
        </p>
      </div>
    </div>
  );
}

