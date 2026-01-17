'use client';

import React from 'react';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { Plus, Edit } from 'lucide-react';
import type { MenuItem } from '@/src/types';

interface MenuListProps {
    menuItems: MenuItem[];
    isLoading: boolean;
    onAddItem: () => void;
    onEditItem: (item: MenuItem) => void;
    onToggleAvailability: (item: MenuItem) => void;
}

export function MenuList({
    menuItems,
    isLoading,
    onAddItem,
    onEditItem,
    onToggleAvailability,
}: MenuListProps) {
    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle>Menu Items</CardTitle>
                    <Button onClick={onAddItem}>
                        <Plus className="w-4 h-4 mr-2" />
                        Add Item
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                {isLoading ? (
                    <div className="text-center py-8">Loading menu...</div>
                ) : menuItems.length === 0 ? (
                    <div className="text-center py-12 text-[hsl(var(--muted-foreground))]">
                        <p>No menu items yet. Add your first item!</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {menuItems.map((item) => (
                            <MenuItemCard
                                key={item.id}
                                item={item}
                                onEdit={onEditItem}
                                onToggleAvailability={onToggleAvailability}
                            />
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

interface MenuItemCardProps {
    item: MenuItem;
    onEdit: (item: MenuItem) => void;
    onToggleAvailability: (item: MenuItem) => void;
}

function MenuItemCard({ item, onEdit, onToggleAvailability }: MenuItemCardProps) {
    return (
        <div className="group relative overflow-hidden rounded-2xl bg-zinc-900 p-5 transition-all duration-300 hover:shadow-lg hover:shadow-black/50">
            <div className="flex items-start justify-between mb-3">
                <div className="space-y-1">
                    <h4 className="text-xl font-bold tracking-tight text-white group-hover:text-[hsl(var(--primary))] transition-colors">
                        {item.item_name}
                    </h4>
                    <p className="text-sm font-medium text-[hsl(var(--muted-foreground))] line-clamp-2">
                        {item.description || 'No description provided'}
                    </p>
                </div>
                <Badge
                    variant={item.is_available ? 'success' : 'secondary'}
                    className="ml-2 shrink-0 px-3 py-1 text-xs font-semibold shadow-sm"
                >
                    {item.is_available ? 'Available' : 'Unavailable'}
                </Badge>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-6 pt-4 border-t border-white/5">
                <div className="flex flex-col">
                    <span className="text-xs font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wider">
                        Price
                    </span>
                    <span className="text-2xl font-bold tracking-tight text-[hsl(var(--primary))]">
                        ₹{item.price}
                    </span>
                </div>

                <div className="flex gap-2 w-full sm:w-auto">
                    <Button
                        size="sm"
                        className="flex-1 sm:flex-none h-9 px-4 rounded-xl bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))] hover:text-white border-0 transition-all duration-300 font-medium"
                        onClick={() => onEdit(item)}
                    >
                        <Edit className="w-4 h-4 mr-1.5" />
                        Edit
                    </Button>

                    <Button
                        size="sm"
                        className={item.is_available
                            ? "flex-1 sm:flex-none h-9 px-4 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white border-0 transition-all duration-300 font-medium"
                            : "flex-1 sm:flex-none h-9 px-4 rounded-xl bg-linear-to-r from-[hsl(var(--primary))] to-emerald-600 text-white shadow-lg shadow-[hsl(var(--primary))]/20 hover:shadow-[hsl(var(--primary))]/40 border-0 transition-all duration-300 font-medium"}
                        onClick={() => onToggleAvailability(item)}
                    >
                        {item.is_available ? 'Disable' : 'Enable'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
