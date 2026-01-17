'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { MapPin, Search, ShoppingCart, ClipboardList, ChefHat, FileText, BarChart3, Users, Star, Plus, Minus, Check, Clock, Bike } from 'lucide-react';
import { cn } from '@/lib/utils';

// --- Visual Skeletons ---

const LocationSearchVisual = () => {
    const [positions, setPositions] = React.useState<{ top: string; left: string }[]>([]);

    React.useEffect(() => {
        setPositions(
            [1, 2, 3].map(() => ({
                top: `${30 + Math.random() * 40}%`,
                left: `${20 + Math.random() * 60}%`,
            }))
        );
    }, []);

    return (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-muted/20">
            {/* Map Background Pattern */}
            <div className="absolute inset-0 opacity-20"
                style={{
                    backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
                    backgroundSize: '20px 20px'
                }}
            />
            {/* Radar Pulse */}
            <motion.div
                className="absolute w-32 h-32 border border-primary/30 rounded-full"
                animate={{ scale: [1, 1.5], opacity: [0.5, 0] }}
                transition={{ duration: 2, repeat: Infinity }}
            />
            <motion.div
                className="absolute w-48 h-48 border border-primary/20 rounded-full"
                animate={{ scale: [1, 1.5], opacity: [0.3, 0] }}
                transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
            />

            {/* Central User Pin */}
            <div className="relative z-10 flex flex-col items-center">
                <div className="w-4 h-4 bg-primary rounded-full border-2 border-background shadow-lg" />
                <div className="px-2 py-1 bg-card rounded-md shadow-sm text-[10px] font-medium mt-1 border">
                    You
                </div>
            </div>

            {/* Nearby Vendors */}
            {positions.map((pos, i) => (
                <motion.div
                    key={i}
                    className="absolute"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: i * 0.5, duration: 0.5 }}
                    style={{
                        top: pos.top,
                        left: pos.left
                    }}
                >
                    <MapPin className="w-5 h-5 text-secondary fill-secondary/20" />
                </motion.div>
            ))}
        </div>
    );
};

const VendorDiscoveryVisual = () => {
    return (
        <div className="w-full h-full p-4 flex flex-col gap-3 overflow-hidden bg-muted/10">
            <div className="flex items-center gap-2 px-2">
                <Search className="w-3 h-3 text-muted-foreground" />
                <div className="h-1.5 w-12 bg-muted rounded-full" />
            </div>
            <div className="flex flex-col gap-2">
                {[1, 2, 3].map((i) => (
                    <motion.div
                        key={i}
                        className="flex items-center gap-3 p-2 rounded-lg bg-card border shadow-sm hover:border-primary/50 transition-colors cursor-pointer"
                        whileHover={{ scale: 1.02, x: 5 }}
                    >
                        <div className="w-8 h-8 rounded-md bg-linear-to-br from-primary/20 to-secondary/20 shrink-0" />
                        <div className="flex flex-col gap-1 flex-1">
                            <div className="flex justify-between items-center">
                                <div className="h-2 w-20 bg-foreground/10 rounded-full" />
                                <div className="flex gap-0.5">
                                    {[1, 2, 3, 4, 5].map(s => (
                                        <Star key={s} className="w-1.5 h-1.5 text-yellow-500 fill-yellow-500" />
                                    ))}
                                </div>
                            </div>
                            <div className="h-1.5 w-12 bg-muted-foreground/20 rounded-full" />
                        </div>
                    </motion.div>
                ))}
            </div>
        </div>
    );
};

const OrderingSystemVisual = () => {
    const [count, setCount] = React.useState(0);

    React.useEffect(() => {
        const interval = setInterval(() => {
            setCount(c => (c >= 3 ? 0 : c + 1));
        }, 2000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="flex flex-col items-center justify-center w-full h-full p-4 bg-muted/10">
            <div className="w-full max-w-[180px] bg-card rounded-xl shadow-sm border overflow-hidden">
                <div className="h-24 bg-linear-to-br from-orange-100 to-orange-50 dark:from-orange-900/20 dark:to-orange-800/10 p-3 flex items-end justify-end">
                    <div className="bg-background/80 backdrop-blur-sm px-2 py-1 rounded-md text-[10px] font-bold shadow-sm">
                        ₹120
                    </div>
                </div>
                <div className="p-3">
                    <div className="h-3 w-3/4 bg-foreground/10 rounded-full mb-2" />
                    <div className="h-2 w-1/2 bg-muted-foreground/20 rounded-full mb-4" />

                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 bg-muted/30 rounded-md p-1">
                            <div className="w-5 h-5 flex items-center justify-center bg-background rounded shadow-sm">
                                <Minus className="w-3 h-3" />
                            </div>
                            <span className="text-xs font-medium w-3 text-center">{count}</span>
                            <motion.div
                                className="w-5 h-5 flex items-center justify-center bg-primary text-primary-foreground rounded shadow-sm"
                                animate={{ scale: count > 0 ? [1, 1.2, 1] : 1 }}
                            >
                                <Plus className="w-3 h-3" />
                            </motion.div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const OrderManagementVisual = () => {
    return (
        <div className="w-full h-full p-4 flex flex-col justify-center gap-4 bg-muted/10">
            {[
                { status: 'Delivered', color: 'bg-green-500', icon: Check },
                { status: 'On the way', color: 'bg-blue-500', icon: Bike },
                { status: 'Preparing', color: 'bg-orange-500', icon: ChefHat }
            ].map((item, i) => (
                <motion.div
                    key={i}
                    className="flex items-center gap-3"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.3 }}
                >
                    <div className={cn("w-6 h-6 rounded-full flex items-center justify-center text-white shadow-sm", item.color)}>
                        <item.icon className="w-3 h-3" />
                    </div>
                    <div className="flex-1 p-2 bg-card rounded-md border shadow-sm flex justify-between items-center">
                        <div className="h-2 w-16 bg-foreground/10 rounded-full" />
                        <div className="h-1.5 w-8 bg-muted-foreground/20 rounded-full" />
                    </div>
                </motion.div>
            ))}
        </div>
    );
};

const KitchenManagementVisual = () => {
    const [active, setActive] = React.useState([true, false, true, true]);

    React.useEffect(() => {
        const interval = setInterval(() => {
            setActive(prev => {
                const next = [...prev];
                const idx = Math.floor(Math.random() * 4);
                next[idx] = !next[idx];
                return next;
            });
        }, 1500);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="w-full h-full p-6 grid grid-cols-2 gap-3 bg-muted/10">
            {active.map((isOn, i) => (
                <motion.div
                    key={i}
                    className={cn(
                        "rounded-xl p-3 flex flex-col justify-between border transition-colors duration-300",
                        isOn ? "bg-card border-primary/30 shadow-sm" : "bg-muted/20 border-transparent opacity-70"
                    )}
                >
                    <div className="flex justify-between items-start">
                        <div className={cn("w-2 h-2 rounded-full", isOn ? "bg-green-500" : "bg-red-500")} />
                        <motion.div
                            className={cn("w-8 h-4 rounded-full p-0.5 flex", isOn ? "bg-primary justify-end" : "bg-muted justify-start")}
                            layout
                        >
                            <motion.div className="w-3 h-3 bg-white rounded-full shadow-sm" layout />
                        </motion.div>
                    </div>
                    <div className="space-y-1.5 mt-2">
                        <div className="h-2 w-12 bg-foreground/10 rounded-full" />
                        <div className="h-1.5 w-8 bg-muted-foreground/20 rounded-full" />
                    </div>
                </motion.div>
            ))}
        </div>
    );
};

const MenuCreationVisual = () => {
    return (
        <div className="w-full h-full p-4 flex flex-col gap-2 bg-muted/10">
            <div className="flex gap-2 mb-2">
                <div className="px-2 py-1 bg-primary/10 text-primary rounded-md text-[10px] font-medium border border-primary/20">Breakfast</div>
                <div className="px-2 py-1 bg-muted text-muted-foreground rounded-md text-[10px] font-medium">Lunch</div>
            </div>
            <div className="space-y-2">
                {[1, 2].map((i) => (
                    <motion.div
                        key={i}
                        className="flex items-center gap-2 p-2 bg-card rounded-lg border shadow-sm"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.2 }}
                    >
                        <div className="w-8 h-8 rounded bg-muted/50" />
                        <div className="flex-1 space-y-1">
                            <div className="h-2 w-20 bg-foreground/10 rounded-full" />
                            <div className="h-1.5 w-12 bg-muted-foreground/20 rounded-full" />
                        </div>
                        <div className="text-muted-foreground">
                            <Plus className="w-4 h-4" />
                        </div>
                    </motion.div>
                ))}
                <motion.div
                    className="w-full h-8 border-2 border-dashed border-primary/20 rounded-lg flex items-center justify-center text-primary/50 text-xs gap-1 cursor-pointer hover:bg-primary/5 transition-colors"
                    whileHover={{ scale: 1.02 }}
                >
                    <Plus className="w-3 h-3" /> Add Item
                </motion.div>
            </div>
        </div>
    );
};

const OrderTrackingVisual = () => {
    return (
        <div className="w-full h-full p-4 flex flex-col bg-muted/10 relative overflow-hidden">
            {/* Map Path */}
            <svg className="absolute inset-0 w-full h-full text-primary/20" style={{ transform: 'scale(1.5)' }}>
                <path d="M10,50 Q50,10 90,50 T170,50" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
            </svg>

            <div className="relative z-10 flex items-center justify-between mt-auto mb-4 px-2">
                <div className="flex flex-col items-center gap-1">
                    <div className="w-2 h-2 bg-green-500 rounded-full ring-4 ring-green-500/20" />
                    <div className="text-[8px] font-medium text-muted-foreground">Kitchen</div>
                </div>

                <motion.div
                    className="absolute top-1/2 left-0 -translate-y-1/2"
                    animate={{ left: ["10%", "90%"] }}
                    transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                >
                    <div className="p-1.5 bg-primary text-primary-foreground rounded-full shadow-lg">
                        <Bike className="w-3 h-3" />
                    </div>
                </motion.div>

                <div className="flex flex-col items-center gap-1">
                    <div className="w-2 h-2 bg-primary rounded-full ring-4 ring-primary/20" />
                    <div className="text-[8px] font-medium text-muted-foreground">You</div>
                </div>
            </div>

            <div className="bg-card p-2 rounded-lg border shadow-sm flex items-center gap-2 z-10">
                <Clock className="w-3 h-3 text-primary" />
                <span className="text-[10px] font-medium">Arriving in 15 mins</span>
            </div>
        </div>
    );
};

const SubscriberAnalysisVisual = () => {
    return (
        <div className="w-full h-full p-5 flex flex-col justify-between bg-muted/10">
            <div className="flex justify-between items-end h-32 gap-2">
                {[40, 70, 50, 90, 60, 80, 95].map((h, i) => (
                    <div key={i} className="w-full flex flex-col justify-end gap-1 group">
                        <motion.div
                            className="w-full bg-primary/80 rounded-t-sm relative"
                            initial={{ height: 0 }}
                            animate={{ height: `${h}%` }}
                            transition={{ duration: 1, delay: i * 0.1 }}
                        >
                            <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-foreground text-background text-[9px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                                {h}%
                            </div>
                        </motion.div>
                    </div>
                ))}
            </div>
            <div className="flex justify-between items-center pt-2 border-t">
                <div className="flex flex-col">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        Total Subscribers
                    </span>
                    <span className="text-lg font-bold text-foreground">1,248</span>
                </div>
                <div className="flex items-center gap-1 text-green-500 text-xs font-medium bg-green-500/10 px-2 py-1 rounded-full">
                    <Plus className="w-3 h-3" /> 12%
                </div>
            </div>
        </div>
    );
};

// --- Main Component ---

interface BentoGridItemProps {
    title: string;
    description: string;
    header: React.ReactNode;
    className?: string;
    icon?: React.ReactNode;
}

const BentoGridItem = ({
    className,
    title,
    description,
    header,
    icon,
}: BentoGridItemProps) => {
    return (
        <motion.div
            className={cn(
                "row-span-1 rounded-3xl group/bento hover:shadow-xl transition duration-200 shadow-input dark:shadow-none p-6 bg-card justify-between flex flex-col space-y-4",
                className
            )}
            whileHover={{ y: -5 }}
        >
            <div className="flex flex-1 w-full h-full min-h-32 rounded-2xl bg-linear-to-br from-neutral-100 to-white dark:from-neutral-900 dark:to-neutral-800 overflow-hidden border border-border/50">
                {header}
            </div>
            <div className="group-hover/bento:translate-x-2 transition duration-200">
                <div className="mb-2 text-primary bg-primary/10 w-fit p-2 rounded-lg">
                    {icon}
                </div>
                <div className="font-sans font-bold text-neutral-600 dark:text-neutral-200 mb-2 mt-2">
                    {title}
                </div>
                <div className="font-sans font-normal text-neutral-600 text-xs dark:text-neutral-300">
                    {description}
                </div>
            </div>
        </motion.div>
    );
};

export function BentoGrid() {
    const items = [
        // Row 1: 4 Customer Features (1 col each)
        {
            title: "Location-Based Search",
            description: "Find the best tiffin services near you instantly.",
            header: <LocationSearchVisual />,
            icon: <MapPin className="h-4 w-4" />,
            className: "md:col-span-1",
        },
        {
            title: "Vendor Discovery",
            description: "Explore a wide variety of verified home chefs and kitchens.",
            header: <VendorDiscoveryVisual />,
            icon: <Search className="h-4 w-4" />,
            className: "md:col-span-1",
        },
        {
            title: "Ordering System",
            description: "Seamless ordering process with just a few clicks.",
            header: <OrderingSystemVisual />,
            icon: <ShoppingCart className="h-4 w-4" />,
            className: "md:col-span-1",
        },
        {
            title: "Order Management",
            description: "Track your active orders and history in real-time.",
            header: <OrderManagementVisual />,
            icon: <ClipboardList className="h-4 w-4" />,
            className: "md:col-span-1",
        },
        // Row 2: 2 Major Vendor Features (2 cols each)
        {
            title: "Kitchen Management",
            description: "Efficiently manage your kitchen operations and availability.",
            header: <KitchenManagementVisual />,
            icon: <ChefHat className="h-4 w-4" />,
            className: "md:col-span-2",
        },
        {
            title: "Subscriber Analysis",
            description: "Gain insights into your customer base and growth.",
            header: <SubscriberAnalysisVisual />,
            icon: <BarChart3 className="h-4 w-4" />,
            className: "md:col-span-2",
        },
        // Row 3: 2 Operational Vendor Features (2 cols each)
        {
            title: "Menu Creation",
            description: "Create and update your daily menus with ease.",
            header: <MenuCreationVisual />,
            icon: <FileText className="h-4 w-4" />,
            className: "md:col-span-2",
        },
        {
            title: "Order Tracking",
            description: "Monitor incoming orders and delivery status.",
            header: <OrderTrackingVisual />,
            icon: <ClipboardList className="h-4 w-4" />,
            className: "md:col-span-2",
        },
    ];

    return (
        <section className="py-20 bg-linear-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
            <div className="container mx-auto px-4">
                <div className="text-center mb-12">
                    <h2 className="text-3xl md:text-4xl font-bold text-foreground font-display mb-4">
                        Everything You Need
                    </h2>
                    <p className="text-muted-foreground max-w-2xl mx-auto">
                        Powerful features designed for both customers seeking delicious meals and vendors managing their culinary business.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 max-w-7xl mx-auto">
                    {items.map((item, i) => (
                        <BentoGridItem
                            key={i}
                            title={item.title}
                            description={item.description}
                            header={item.header}
                            icon={item.icon}
                            className={item.className}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
