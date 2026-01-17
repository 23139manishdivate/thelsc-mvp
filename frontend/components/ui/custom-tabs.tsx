'use client';

import React, { useState, ReactNode, useId, useRef, useCallback } from 'react';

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
    const uniqueId = useId();
    const tabListRef = useRef<HTMLDivElement>(null);

    // Track previous defaultTab to only update when it changes
    // Pattern: https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
    const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab);

    if (defaultTab !== prevDefaultTab) {
        setPrevDefaultTab(defaultTab);
        if (defaultTab && tabs.some(tab => tab.id === defaultTab)) {
            setActiveTab(defaultTab);
        }
    }

    const handleTabClick = (tabId: string) => {
        setActiveTab(tabId);
        if (onChange) {
            onChange(tabId);
        }
    };

    // Handle keyboard navigation
    const handleKeyDown = useCallback((event: React.KeyboardEvent, currentIndex: number) => {
        let newIndex = currentIndex;

        switch (event.key) {
            case 'ArrowLeft':
                event.preventDefault();
                newIndex = currentIndex === 0 ? tabs.length - 1 : currentIndex - 1;
                break;
            case 'ArrowRight':
                event.preventDefault();
                newIndex = currentIndex === tabs.length - 1 ? 0 : currentIndex + 1;
                break;
            case 'Home':
                event.preventDefault();
                newIndex = 0;
                break;
            case 'End':
                event.preventDefault();
                newIndex = tabs.length - 1;
                break;
            default:
                return;
        }

        // Focus and activate the new tab
        const newTabId = tabs[newIndex].id;
        setActiveTab(newTabId);
        if (onChange) {
            onChange(newTabId);
        }

        // Focus the new tab button
        const tabList = tabListRef.current;
        if (tabList) {
            const buttons = tabList.querySelectorAll('[role="tab"]');
            (buttons[newIndex] as HTMLElement)?.focus();
        }
    }, [tabs, onChange]);

    const getTabId = (tabId: string) => `tab-${uniqueId}-${tabId}`;
    const getPanelId = (tabId: string) => `tabpanel-${uniqueId}-${tabId}`;

    return (
        <div className="w-full">
            {/* Tab Headers */}
            <div className="border-b border-[hsl(var(--border))]">
                <div
                    ref={tabListRef}
                    role="tablist"
                    aria-label="Dashboard views"
                    className="flex items-center gap-4 md:gap-8 overflow-x-auto pb-2 w-full smart-scroll"
                >
                    {tabs.map((tab, index) => {
                        const isSelected = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                id={getTabId(tab.id)}
                                role="tab"
                                aria-selected={isSelected}
                                aria-controls={getPanelId(tab.id)}
                                tabIndex={isSelected ? 0 : -1}
                                onClick={() => handleTabClick(tab.id)}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                className={`
                                    flex items-center gap-2 px-2 py-4 font-medium text-sm transition-colors relative whitespace-nowrap shrink-0
                                    min-h-[44px]
                                    ${isSelected
                                        ? 'text-[hsl(var(--primary))]'
                                        : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
                                    }
                                `}
                            >
                                {tab.icon}
                                {tab.label}
                                {isSelected && (
                                    <span
                                        className="absolute bottom-0 left-0 right-0 h-0.5 bg-[hsl(var(--primary))] animate-scale-in"
                                        aria-hidden="true"
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Tab Content */}
            <div
                id={getPanelId(activeTab)}
                role="tabpanel"
                aria-labelledby={getTabId(activeTab)}
                tabIndex={0}
                className="mt-6 focus:outline-none"
            >
                {children(activeTab)}
            </div>
        </div>
    );
};

export default Tabs;
