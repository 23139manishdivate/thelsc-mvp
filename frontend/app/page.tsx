'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UtensilsCrossed, ChefHat, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Footer1 } from '@/components/Footer1';
import { CTA1 } from '@/components/CTA1';
import { Header1 } from '@/components/Header1';
import dynamic from 'next/dynamic';
import { StructuredData } from '@/components/StructuredData';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect } from 'react';

const BentoGrid = dynamic(() => import('@/components/BentoGrid').then((mod) => mod.BentoGrid), {
  ssr: true,
});

export default function Home() {
  const t = useTranslations();
  const router = useRouter();
  const { isAuthenticated, role, isLoading } = useAuth();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://thelsc.in';

  // Redirect logged-in users directly to their dashboard
  // This ensures the PWA and browser both open the correct dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated && role) {
      router.replace(role === 'vendor' ? '/vendor' : '/customer');
    }
  }, [isAuthenticated, role, isLoading, router]);

  // Structured data for SEO (JSON-LD)
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'TheLSC',
    alternateName: 'TiffinSys',
    description: 'Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.',
    url: siteUrl,
    applicationCategory: 'FoodService',
    operatingSystem: 'Web',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.5',
      ratingCount: '100',
    },
    featureList: [
      'Discover local tiffin vendors',
      'Order daily meals',
      'Track order history',
      'Manage vendor profiles',
      'Analytics dashboard',
    ],
  };

  return (
    <>
      <StructuredData data={structuredData} />
      <div className="min-h-screen">
        {/* Main Content Wrapper - Slides over fixed footer */}
        <div className="relative z-10 bg-[hsl(var(--background))] shadow-[0_10px_40px_rgba(0,0,0,0.5)] dark:shadow-[0_10px_40px_rgba(0,0,0,0.8)] rounded-b-[3rem] mb-0 lg:mb-[400px] overflow-hidden">
          {/* Header */}
          <Header1 />

          {/* Hero Section */}
          <section
            className="relative overflow-hidden min-h-screen flex items-center justify-center pt-20"
            onMouseMove={(e) => {
              const { left, top } = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - left;
              const y = e.clientY - top;
              e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
              e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
            }}
          >
            {/* Gradient Background - Light Mode */}
            <div className="absolute inset-0 gradient-primary opacity-10 dark:opacity-0 transition-opacity duration-300" />

            {/* Dark Mode Background - Deep Gradient + Noise */}
            <div className="absolute inset-0 hidden dark:block bg-[radial-gradient(ellipse_at_top,var(--tw-gradient-stops))] from-gray-700 via-gray-900 to-black -z-30" />

            {/* Noise Texture - Visible Grain */}
            <div className="absolute inset-0 hidden dark:block opacity-30 pointer-events-none -z-20"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.6' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='1'/%3E%3C/svg%3E")`,
                mixBlendMode: 'soft-light'
              }}
            />

            {/* Grid Pattern - Light Mode */}
            <div className="absolute inset-0 block dark:hidden -z-10 mask-[radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]">
              <div
                className="absolute inset-0 bg-linear-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] opacity-15"
                style={{
                  maskImage: 'linear-gradient(to right, black 1px, transparent 1px), linear-gradient(to bottom, black 1px, transparent 1px)',
                  WebkitMaskImage: 'linear-gradient(to right, black 1px, transparent 1px), linear-gradient(to bottom, black 1px, transparent 1px)',
                  maskSize: '30px 30px',
                  WebkitMaskSize: '30px 30px'
                }}
              />
            </div>

            {/* Grid Pattern - Dark Mode */}
            <div className="absolute inset-0 hidden dark:block -z-10 mask-[radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]">
              <div
                className="absolute inset-0 bg-linear-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] opacity-25"
                style={{
                  maskImage: 'linear-gradient(to right, black 1px, transparent 1px), linear-gradient(to bottom, black 1px, transparent 1px)',
                  WebkitMaskImage: 'linear-gradient(to right, black 1px, transparent 1px), linear-gradient(to bottom, black 1px, transparent 1px)',
                  maskSize: '30px 30px',
                  WebkitMaskSize: '30px 30px'
                }}
              />
            </div>

            {/* Mouse Spotlight Effect - Enhanced blend */}
            <div
              className="absolute inset-0 hidden dark:block -z-10 transition-opacity duration-300"
              style={{
                background: `radial-gradient(800px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(255,255,255,0.03), transparent 40%)`
              }}
            />

            <div className="container mx-auto px-4 py-20 relative z-10">
              <div className="max-w-4xl mx-auto text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[hsl(var(--primary))]/10 border border-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] text-sm font-medium mb-6 animate-fade-in">
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>{t('home.hero.badge')}</span>
                </div>

                <h1 className="text-5xl md:text-6xl text-[hsl(var(--foreground))] font-(--font-display) mb-6 animate-fade-in">
                  {t('home.hero.title')}
                  <span className="block bg-linear-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] bg-clip-text text-transparent">
                    {t('home.hero.titleHighlight')}
                  </span>
                </h1>

                <p className="text-xl text-[hsl(var(--muted-foreground))] mb-10 max-w-2xl mx-auto animate-fade-in">
                  {t('home.hero.description')}
                </p>

                <div className="flex flex-col sm:flex-row gap-4 justify-center animate-fade-in">
                  <Link
                    href="/login"
                    className="w-full sm:w-auto px-8 py-4 bg-[hsl(var(--primary))] text-white rounded-2xl font-medium text-lg shadow-lg hover:shadow-xl hover:bg-[hsl(var(--primary-dark))] transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <Users className="w-5 h-5" />
                    {t('home.hero.orderAsCustomer')}
                  </Link>

                  <Link
                    href="/vendor/login"
                    className="w-full sm:w-auto px-8 py-4 bg-[hsl(var(--background))] dark:bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] rounded-2xl font-medium text-lg border-2 border-[hsl(var(--border))] hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--muted))] dark:hover:bg-[hsl(var(--muted))]/80 shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <ChefHat className="w-5 h-5" />
                    {t('home.hero.registerAsVendor')}
                  </Link>
                </div>
              </div>
            </div>
            {/* Smooth Transition Overlay */}
            <div className="absolute bottom-0 left-0 w-full h-32 bg-linear-to-t from-[hsl(var(--background))] to-transparent z-20 pointer-events-none" />
          </section>

          {/* Features Section - Bento Grid */}
          <BentoGrid />


          {/* CTA Section */}
          <CTA1 />
        </div>

        {/* Footer - Fixed at bottom, revealed by margin-bottom on main content */}
        <Footer1 />
      </div>
    </>
  );
}
