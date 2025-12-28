import type { Metadata } from "next";
import { Poppins, Inter } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "@/components/Providers";
import { ServiceWorkerRegistration } from "./_components/service-worker-registration";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";


const poppins = Poppins({
  subsets: ["latin"],
  variable: "--font-poppins",
  display: "swap",
  weight: ["600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600"],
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
          {/* Google Fonts preconnect for optimal loading */}
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600&family=Poppins:ital,wght@0,600;0,700;0,800&display=swap" rel="stylesheet" />
        </head>
        <body className={`${inter.variable} ${poppins.variable} ${GeistMono.variable} antialiased font-sans`} suppressHydrationWarning>
          <Providers>
            <main id="main-scroll-container" className="h-[100dvh] w-full overflow-y-auto overflow-x-hidden">
              {children}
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
