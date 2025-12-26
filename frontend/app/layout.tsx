import type { Metadata } from "next";
import { Rethink_Sans, Space_Grotesk, Manrope } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "@/components/Providers";
import { ServiceWorkerRegistration } from "./_components/service-worker-registration";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";

const rethink = Rethink_Sans({
  subsets: ["latin"],
  variable: "--font-rethink",
  display: "swap",
});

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
        <body className={`${manrope.variable} ${rethink.variable} ${spaceGrotesk.variable} ${GeistSans.variable} ${GeistMono.variable} antialiased font-sans`} suppressHydrationWarning>
          <Providers>
            {children}
            <Analytics />
            <SpeedInsights />
          </Providers>
          <ServiceWorkerRegistration />
        </body>
      </html>
    </ClerkProvider>
  );
}
