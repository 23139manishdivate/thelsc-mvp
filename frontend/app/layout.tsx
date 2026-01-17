import type { Metadata } from "next";
import { Space_Grotesk, Manrope } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "@/components/Providers";
import { ServiceWorkerRegistration } from "./_components/service-worker-registration";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";


const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://your-domain.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "TheLSC - Connect with Local Tiffin Vendors",
    template: "%s | TheLSC",
  },
  description: "Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep. Join TheLSC today!",
  keywords: [
    "tiffin service",
    "meal delivery",
    "home cooked meals",
    "local food vendors",
    "daily meal ordering",
    "tiffin system",
    "food delivery",
    "homemade meals",
    "meal subscription",
  ],
  authors: [{ name: "TheLSC" }],
  creator: "TheLSC",
  publisher: "TheLSC",
  manifest: "/manifest.webmanifest",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "TheLSC",
    title: "TheLSC - Connect with Local Tiffin Vendors",
    description: "Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.",
    images: [
      {
        url: `${siteUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: "TheLSC - Tiffin Service Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TheLSC - Connect with Local Tiffin Vendors",
    description: "Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.",
    images: [`${siteUrl}/og-image.png`],
  },
  alternates: {
    canonical: siteUrl,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TiffinSys",
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    // Add your verification codes here when you set up Google Search Console, Bing, etc.
    // google: 'your-google-verification-code',
    // yandex: 'your-yandex-verification-code',
    // yahoo: 'your-yahoo-verification-code',
  },
};

export const viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      signInUrl="/login"
      signUpUrl="/register"
      afterSignOutUrl="/"
    >
      <html lang="en" suppressHydrationWarning>
        <head>
          {/* Preconnect to backend API for faster initial requests */}
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_API_URL || "https://thelsc-backend.onrender.com"} />
          <link rel="dns-prefetch" href={process.env.NEXT_PUBLIC_API_URL || "https://thelsc-backend.onrender.com"} />
          {/* Preconnect to Clerk for faster authentication */}
          <link rel="preconnect" href="https://clerk.com" />
          <link rel="dns-prefetch" href="https://clerk.com" />
        </head>
        <body className={`${manrope.variable} ${spaceGrotesk.variable} ${GeistMono.variable} antialiased font-sans`} suppressHydrationWarning>
          {/* Skip Link for Keyboard Accessibility */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-100 focus:px-4 focus:py-2 focus:bg-[hsl(var(--primary))] focus:text-[hsl(var(--primary-foreground))] focus:rounded-md focus:text-sm focus:font-medium focus:shadow-lg focus:outline-none"
          >
            Skip to main content
          </a>
          <Providers>
            <main id="main-scroll-container" className="h-dvh w-full overflow-y-auto overflow-x-hidden">
              <div id="main-content">
                {children}
              </div>
            </main>
            <Analytics />
            <SpeedInsights />
          </Providers>
          <ServiceWorkerRegistration />
        </body>
      </html>
    </ClerkProvider>
  );
}
