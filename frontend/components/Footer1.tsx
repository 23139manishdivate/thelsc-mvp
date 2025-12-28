import Link from "next/link";
import { useEffect, useState } from "react";

export const Footer1 = () => {
    const navigationItems = [
        {
            title: "Quick Links",
            items: [
                {
                    title: "Home",
                    href: "/",
                },
                {
                    title: "Customer Login",
                    href: "/login",
                },
                {
                    title: "Vendor Login",
                    href: "/vendor/login",
                },
                {
                    title: "Register",
                    href: "/register",
                },
            ],
        },
        {
            title: "For Customers",
            items: [
                {
                    title: "Browse Vendors",
                    href: "/customer",
                },
                {
                    title: "My Orders",
                    href: "/customer/orders",
                },
                {
                    title: "Billing",
                    href: "/customer/billing",
                },
                {
                    title: "Profile",
                    href: "/profile",
                },
            ],
        },
        {
            title: "For Vendors",
            items: [
                {
                    title: "Vendor Dashboard",
                    href: "/vendor",
                },
                {
                    title: "Register as Vendor",
                    href: "/register?role=vendor",
                },
                {
                    title: "Manage Orders",
                    href: "/vendor",
                },
                {
                    title: "Analytics",
                    href: "/vendor",
                },
            ],
        },
    ];

    const [scrollProgress, setScrollProgress] = useState(0);

    useEffect(() => {
        const container = document.getElementById('main-scroll-container');
        if (!container) return;

        const handleScroll = () => {
            const windowHeight = container.clientHeight;
            const documentHeight = container.scrollHeight;
            const scrollTop = container.scrollTop;
            const scrollableDistance = documentHeight - windowHeight;

            // Calculate how close we are to the bottom (0 to 1)
            // We only care about the last part of the scroll where the footer is revealed
            const footerHeight = 500; // Approximate max footer height
            const startReveal = scrollableDistance - footerHeight;

            if (scrollTop > startReveal) {
                const progress = (scrollTop - startReveal) / footerHeight;
                setScrollProgress(Math.min(Math.max(progress, 0), 1));
            } else {
                setScrollProgress(0);
            }
        };

        container.addEventListener("scroll", handleScroll);
        // Initial check
        handleScroll();
        return () => container.removeEventListener("scroll", handleScroll);
    }, []);

    return (
        <div className="w-full h-auto lg:h-[400px] flex items-center justify-center relative lg:fixed bottom-0 left-0 z-0 bg-white/60 dark:bg-neutral-900/60 backdrop-blur-xl border-t border-[hsl(var(--border))] transition-colors duration-300 overflow-hidden">
            {/* Large Reveal Text */}
            {/* Large Reveal Text */}
            <div
                className="absolute top-1/2 left-1/2 w-auto pointer-events-none select-none transition-transform duration-100 ease-out will-change-transform"
                style={{
                    opacity: 0.1 + (scrollProgress * 0.2), // Fade in slightly more
                    transform: `translate(-50%, -50%) scale(${0.9 + (scrollProgress * 0.1)})` // Scale up from center
                }}
            >
                <h1 className="text-[20vw] font-bold leading-none tracking-tighter bg-gradient-to-r from-[hsl(var(--primary))] via-[hsl(var(--secondary))] to-[hsl(var(--accent))] bg-clip-text text-transparent blur-sm whitespace-nowrap">
                    TheLSC
                </h1>
            </div>

            <div className="container mx-auto px-4 relative z-10 pt-10 pointer-events-auto">
                <div className="grid lg:grid-cols-2 gap-10 items-start">
                    {/* Left Section - Brand Info */}
                    <div className="flex gap-8 flex-col items-start">
                        <div className="flex gap-4 flex-col">
                            <h2 className="text-3xl md:text-5xl tracking-tighter max-w-xl font-bold text-left bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] bg-clip-text text-transparent">
                                TheLSC
                            </h2>
                            <p className="text-lg max-w-lg leading-relaxed tracking-tight text-muted-foreground text-left">
                                Your trusted platform for managing daily tiffin services. Fresh, homemade meals delivered right to your doorstep.
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-12 w-full">
                            <div className="flex flex-col text-sm leading-relaxed tracking-tight text-muted-foreground text-left gap-1">
                                <p className="font-semibold text-foreground mb-2">Contact Us</p>
                                <p>Email: support@thelsc.in</p>
                            </div>
                        </div>
                    </div>

                    {/* Right Section - Navigation Links */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-10 items-start lg:pl-20">
                        {navigationItems.map((item) => (
                            <div
                                key={item.title}
                                className="flex text-base gap-3 flex-col items-start"
                            >
                                <p className="text-xl font-semibold text-foreground">{item.title}</p>
                                <div className="flex flex-col gap-3 relative z-20">
                                    {item.items &&
                                        item.items.map((subItem) => (
                                            <Link
                                                key={subItem.title}
                                                href={subItem.href}
                                                className="text-zinc-600 dark:text-zinc-200 hover:text-[hsl(var(--primary))] transition-colors text-sm font-medium cursor-pointer"
                                            >
                                                {subItem.title}
                                            </Link>
                                        ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Bottom Copyright */}
                <div className="mt-12 pt-6 border-t border-border text-center">
                    <p className="text-sm text-muted-foreground/60">
                        © {new Date().getFullYear()} TheLSC. All rights reserved.
                    </p>
                </div>
            </div>
        </div>
    );
};
