"use client";

import Button from "@/components/ui/button";
import {
    NavigationMenu,
    NavigationMenuContent,
    NavigationMenuItem,
    NavigationMenuLink,
    NavigationMenuList,
    NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { DarkModeToggle } from "@/components/DarkModeToggle";
import { Menu, MoveRight, X, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

export const Header1 = () => {
    const navigationItems = [
        {
            title: "Home",
            href: "/",
            description: "",
        },
        {
            title: "For Customers",
            description: "Browse vendors and manage your daily tiffin orders with ease.",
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
            description: "Manage your tiffin service and grow your business efficiently.",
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

    const [isOpen, setOpen] = useState(false);
    return (
        <motion.header
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="w-full z-40 fixed top-0 left-0 bg-white/60 dark:bg-neutral-900/60 backdrop-blur-xl border-b border-[hsl(var(--border))] shadow-sm transition-colors duration-300"
        >
            <div className="container relative mx-auto min-h-20 flex gap-4 flex-row lg:grid lg:grid-cols-3 items-center px-4">
                {/* Left Navigation - Desktop */}
                <div className="justify-start items-center gap-4 lg:flex hidden flex-row">
                    <NavigationMenu className="flex justify-start items-start">
                        <NavigationMenuList className="flex justify-start gap-2 flex-row">
                            {navigationItems.map((item) => (
                                <NavigationMenuItem key={item.title}>
                                    {item.href ? (
                                        <NavigationMenuLink asChild>
                                            <Link href={item.href}>
                                                <Button
                                                    variant="ghost"
                                                    className="nav-link !bg-transparent hover:!bg-transparent text-foreground hover:text-emerald-500 transition-colors duration-200 px-2"
                                                >
                                                    {item.title}
                                                </Button>
                                            </Link>
                                        </NavigationMenuLink>
                                    ) : (
                                        <>
                                            <NavigationMenuTrigger className="nav-link !bg-transparent hover:!bg-transparent focus:!bg-transparent data-[active]:!bg-transparent data-[state=open]:!bg-transparent text-foreground hover:text-emerald-500 transition-colors px-2">
                                                {item.title}
                                            </NavigationMenuTrigger>
                                            <NavigationMenuContent className="!w-[450px] p-4 bg-[hsl(var(--background))] border border-[hsl(var(--border))] shadow-lg rounded-2xl">
                                                <div className="flex flex-col lg:grid grid-cols-2 gap-4">
                                                    <div className="flex flex-col h-full justify-between">
                                                        <div className="flex flex-col">
                                                            <p className="text-base font-semibold text-[hsl(var(--foreground))]">{item.title}</p>
                                                            <p className="text-[hsl(var(--muted-foreground))] text-sm mt-2">
                                                                {item.description}
                                                            </p>
                                                        </div>
                                                        <Link href="/login">
                                                            <Button
                                                                size="sm"
                                                                className="mt-10 bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary-dark))] text-white !rounded-full"
                                                            >
                                                                Get Started
                                                            </Button>
                                                        </Link>
                                                    </div>
                                                    <div className="flex flex-col text-sm h-full justify-end">
                                                        {item.items?.map((subItem) => (
                                                            <NavigationMenuLink key={subItem.title} asChild>
                                                                <Link
                                                                    href={subItem.href}
                                                                    className="flex flex-row justify-between items-center hover:bg-[hsl(var(--muted))] py-2 px-4 rounded-lg transition-colors text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))]"
                                                                >
                                                                    <span>{subItem.title}</span>
                                                                    <MoveRight className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                                                                </Link>
                                                            </NavigationMenuLink>
                                                        ))}
                                                    </div>
                                                </div>
                                            </NavigationMenuContent>
                                        </>
                                    )}
                                </NavigationMenuItem>
                            ))}
                        </NavigationMenuList>
                    </NavigationMenu>
                </div>

                {/* Center Logo */}
                <div className="flex lg:justify-center">
                    <Link href="/" className="flex items-center gap-2 group">
                        <motion.div
                            whileHover={{ rotate: 180 }}
                            transition={{ duration: 0.5 }}
                        >
                            <UtensilsCrossed className="w-6 h-6 text-[hsl(var(--primary))]" />
                        </motion.div>
                        <span className="font-bold text-lg bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] bg-clip-text text-transparent">
                            TheLSC
                        </span>
                    </Link>
                </div>

                {/* Right Actions - Desktop */}
                <div className="flex justify-end w-full gap-3 items-center">
                    <DarkModeToggle />
                    <Link href="/login" className="hidden md:inline">
                        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                            <Button
                                variant="outline"
                                className="border-2 border-[hsl(var(--border))] hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))/10] text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))] shadow-md hover:shadow-lg transition-all duration-200 !rounded-full"
                            >
                                Sign in
                            </Button>
                        </motion.div>
                    </Link>
                    <Link href="/register">
                        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                            <Button className="bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary-dark))] text-white shadow-md hover:shadow-lg transition-all duration-200 !rounded-xl">
                                Get Started
                            </Button>
                        </motion.div>
                    </Link>
                </div>

                {/* Mobile Menu Toggle */}
                <div className="flex w-12 shrink lg:hidden items-end justify-end">
                    <Button
                        variant="ghost"
                        onClick={() => setOpen(!isOpen)}
                        className="hover:bg-[hsl(var(--muted))]"
                    >
                        {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                    </Button>
                    <AnimatePresence>
                        {isOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: -20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -20 }}
                                transition={{ duration: 0.2 }}
                                className="absolute top-20 border-t border-[hsl(var(--border))] flex flex-col w-full right-0 bg-[hsl(var(--background))] shadow-lg py-4 container gap-4 rounded-b-2xl max-h-[80vh] overflow-y-auto overscroll-contain"
                            >
                                {/* Dark Mode Toggle in Mobile Menu */}
                                <div className="flex items-center justify-between pb-3 border-b border-[hsl(var(--border))] px-4">
                                    <span className="text-xs font-medium text-[hsl(var(--foreground))]">Dark Mode</span>
                                    <DarkModeToggle />
                                </div>

                                {navigationItems.map((item) => (
                                    <div key={item.title} className="px-4">
                                        <div className="flex flex-col gap-1">
                                            {item.href ? (
                                                <Link
                                                    href={item.href}
                                                    className="flex justify-between items-center text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))] transition-colors py-2"
                                                    onClick={() => setOpen(false)}
                                                >
                                                    <span className="text-sm font-semibold">{item.title}</span>
                                                    <MoveRight className="w-4 h-4 stroke-1 text-[hsl(var(--muted-foreground))]" />
                                                </Link>
                                            ) : (
                                                <p className="text-sm font-semibold text-[hsl(var(--foreground))] py-1">{item.title}</p>
                                            )}
                                            {item.items &&
                                                item.items.map((subItem) => (
                                                    <Link
                                                        key={subItem.title}
                                                        href={subItem.href}
                                                        className="flex justify-between items-center pl-4 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] transition-colors py-1.5 text-sm"
                                                        onClick={() => setOpen(false)}
                                                    >
                                                        <span>{subItem.title}</span>
                                                        <MoveRight className="w-3 h-3 stroke-1" />
                                                    </Link>
                                                ))}
                                        </div>
                                    </div>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </motion.header>
    );
};
