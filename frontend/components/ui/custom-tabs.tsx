'use client';

import React, { useState, useEffect, ReactNode } from 'react';

interface Tab {
    id: string;
    label: string;
    icon?: ReactNode;
}

interface TabsProps {
    tabs: Tab[];
    defaultTab?: string;
    onChange?: (tabId: string) => void;
    children: (activeTab: string) => ReactNode;
}

const Tabs: React.FC<TabsProps> = ({ tabs, defaultTab, onChange, children }) => {
    const [activeTab, setActiveTab] = useState(defaultTab || tabs[0]?.id || '');

    // Sync with defaultTab prop changes (e.g., when navigating from URL)
    useEffect(() => {
        if (defaultTab && tabs.some(tab => tab.id === defaultTab)) {
            setActiveTab(defaultTab);
        }
    }, [defaultTab, tabs]);

    const handleTabClick = (tabId: string) => {
        setActiveTab(tabId);
        if (onChange) {
            onChange(tabId);
        }
    };

    return (
        <div className="w-full">
            {/* Tab Headers */}
            <div className="border-b border-[hsl(var(--border))]">
                <div className="flex items-center gap-4 md:gap-8 overflow-x-auto pb-2 w-full smart-scroll">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => handleTabClick(tab.id)}
                            className={`
                flex items-center gap-2 px-1 py-4 font-medium text-sm transition-colors relative whitespace-nowrap flex-shrink-0
                ${activeTab === tab.id
                                    ? 'text-[hsl(var(--primary))]'
                                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
                                }
              `}
                        >
                            {tab.icon}
                            {tab.label}
                            {activeTab === tab.id && (
                                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[hsl(var(--primary))] animate-scale-in" />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* Tab Content */}
            <div className="mt-6">
                {children(activeTab)}
            </div>
        </div>
    );
};

export default Tabs;
