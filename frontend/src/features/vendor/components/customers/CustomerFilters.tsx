'use client';

import React from 'react';
import { Search, User, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

type TabType = 'all' | 'subscribers' | 'guests';

interface CustomerFiltersProps {
    activeTab: TabType;
    onTabChange: (tab: TabType) => void;
    searchQuery: string;
    onSearchChange: (query: string) => void;
}

export function CustomerFilters({
    activeTab,
    onTabChange,
    searchQuery,
    onSearchChange
}: CustomerFiltersProps) {
    const tabs = [
        { id: 'all' as TabType, label: 'All Customers', icon: User },
        { id: 'subscribers' as TabType, label: 'Subscribers', icon: Star },
        { id: 'guests' as TabType, label: 'Guests', icon: User }
    ];

    return (
        <div className="bg-zinc-900/50 backdrop-blur-md border border-white/10 p-1.5 rounded-2xl flex flex-col md:flex-row gap-4 items-center shadow-2xl">
            {/* Tab Switcher */}
            <div className="grid grid-cols-3 md:flex bg-black/40 p-1 rounded-xl w-full md:w-auto h-auto md:min-h-[44px] gap-1">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => onTabChange(tab.id)}
                        className={cn(
                            "flex items-center justify-center gap-1.5 sm:gap-2 px-2 md:px-5 py-2 md:py-1.5 rounded-lg text-[10px] sm:text-xs md:text-sm font-medium transition-all duration-300 w-full md:w-auto whitespace-nowrap",
                            activeTab === tab.id
                                ? "bg-primary text-white shadow-lg shadow-primary/25"
                                : "text-muted-foreground hover:text-white hover:bg-white/5"
                        )}
                    >
                        <tab.icon className={cn("w-3 h-3 md:w-4 md:h-4", activeTab === tab.id ? "fill-current" : "")} />
                        <span className="truncate">{tab.label}</span>
                    </button>
                ))}
            </div>

            <div className="h-6 w-px bg-white/10 hidden md:block" />

            {/* Search Bar */}
            <div className="relative flex-1 w-full group">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <input
                    placeholder="Search by name or phone number..."
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    className="w-full bg-black/20 border border-white/5 hover:border-white/10 focus:border-primary/50 text-white placeholder:text-muted-foreground/50 rounded-xl py-2.5 pl-11 pr-4 text-sm outline-none transition-all duration-300 focus:ring-4 focus:ring-primary/10"
                />
            </div>
        </div>
    );
}

export type { TabType };
