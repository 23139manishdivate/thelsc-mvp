import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ArrowLeft, ChefHat, Clock, ShieldCheck, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';

interface AuthSplitLayoutProps {
    children: React.ReactNode;
    title: string;
    subtitle: string;
    backLink?: string;
    showRightSide?: boolean;
    rightHeadline?: React.ReactNode;
    rightDescription?: string;
}

export function AuthSplitLayout({
    children,
    title,
    subtitle,
    backLink = '/',
    showRightSide = true,
    rightHeadline,
    rightDescription,
}: AuthSplitLayoutProps) {
    return (
        <div className="flex items-center justify-center w-full max-w-[1000px]">
            <div className="w-full grid grid-cols-1 md:grid-cols-2 rounded-[2rem] overflow-hidden shadow-2xl border border-white/10 bg-[#0f0f10] min-h-[500px] md:min-h-[580px]">
                {/* Left Side: Form */}
                <div className="relative z-10 flex flex-col p-6 sm:p-8 md:p-10 justify-center bg-[#121212]">
                    {/* Header with Back Link */}
                    <div className="flex items-center justify-between mb-8">
                        <Link
                            href={backLink}
                            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-all duration-300"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </Link>

                        {/* Logo Removed */}
                    </div>

                    <div className="mb-6">
                        <h1 className="text-2xl font-bold tracking-tight text-white mb-2">{title}</h1>
                        <p className="text-white/50 text-sm">{subtitle}</p>
                    </div>

                    {/* Form Content */}
                    <div className="flex-1 w-full max-w-sm mx-auto md:mx-0">
                        {children}
                    </div>

                    <div className="mt-8 text-center text-xs text-white/30">
                        <p>By continuing, you agree to our Terms of Service and Privacy Policy.</p>
                    </div>
                </div>

                {/* Right Side: Sophisticated Static Gradient */}
                {showRightSide && (
                    <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className="relative hidden md:flex flex-col justify-center p-12 bg-black/20 overflow-hidden"
                    >
                        {/* 1. Base Dark Background (using theme variable if possible, or fallback to reliable dark) */}
                        <div className="absolute inset-0 bg-[hsl(var(--background))]" />

                        {/* 2. Main Gradient Mesh (Emerald Dominant with Silver accents) */}
                        <div
                            className="absolute inset-0 opacity-40"
                            style={{
                                backgroundImage: `
                                    radial-gradient(circle at 80% 20%, hsl(var(--primary) / 0.2) 0%, transparent 60%),
                                    radial-gradient(circle at 20% 80%, hsl(var(--primary) / 0.15) 0%, transparent 60%),
                                    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.05) 0%, transparent 50%)
                                `
                            }}
                        />

                        {/* 3. Luminous Emerald Orbs (Screen Blend for Light) */}
                        <div
                            className="absolute -top-[20%] -right-[10%] w-[900px] h-[900px] bg-[hsl(var(--primary))]/25 rounded-full blur-[140px] mix-blend-screen"
                        />
                        <div
                            className="absolute -bottom-[20%] -left-[10%] w-[900px] h-[900px] bg-[hsl(var(--primary))]/15 rounded-full blur-[140px] mix-blend-screen"
                        />

                        {/* 4. Silvery White Ethereal Flow (The "Magical" Element) */}
                        <div
                            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/10 rounded-full blur-[120px] mix-blend-overlay"
                        />

                        {/* 5. Subtle Secondary Amber Glow (Just a hint for warmth) */}
                        <div
                            className="absolute bottom-[10%] right-[10%] w-[500px] h-[500px] bg-[hsl(var(--secondary))]/10 rounded-full blur-[120px] mix-blend-screen"
                        />

                        {/* 6. Texture/Noise Overlay */}
                        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "url('/noise.png')" }} />

                        {/* 7. Glass/Silver Reflection Effect */}
                        <div
                            className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent opacity-20 transform -skew-x-12 mix-blend-overlay"
                        />

                        {/* 8. Silver Beam of Light (The "Beam" Effect) - Balanced Visibility */}
                        <div
                            className="absolute -top-[50%] left-[50%] w-[350px] h-[200%] bg-gradient-to-b from-transparent via-white/20 to-transparent transform rotate-[25deg] blur-3xl mix-blend-screen pointer-events-none"
                        />

                        {/* 9. Clean Overlay for Text Contrast */}
                        <div className="absolute inset-0 bg-black/10 backdrop-blur-[1px]" />



                        {/* Content */}
                        <div className="relative z-10 space-y-6 max-w-md mx-auto text-center md:text-left">
                            {rightHeadline || (
                                <h2 className="text-3xl md:text-4xl font-bold font-display leading-tight text-white tracking-tight drop-shadow-md">
                                    Authentic <br />
                                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-300">
                                        Flavors
                                    </span>, <br />
                                    Delivered.
                                </h2>
                            )}

                            <p className="text-lg text-emerald-100/80 leading-relaxed font-body font-light">
                                {rightDescription || "Experience the warmth of home-cooked meals connected directly from local kitchens to your table."}
                            </p>
                        </div>
                    </motion.div>
                )}
            </div>
        </div >
    );
}
