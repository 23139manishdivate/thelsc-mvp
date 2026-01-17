'use client';

import React from 'react';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import Modal from '@/components/ui/modal';
import type { MenuItem } from '@/src/types';

interface MenuFormData {
    item_name: string;
    price: string;
    description: string;
    is_available: boolean;
}

interface MenuItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    editingMenuItem: MenuItem | null;
    menuForm: MenuFormData;
    setMenuForm: (form: MenuFormData) => void;
    menuError: string;
    isAddingItem: boolean;
    onSave: (e: React.FormEvent) => void;
}

export function MenuItemModal({
    isOpen,
    onClose,
    editingMenuItem,
    menuForm,
    setMenuForm,
    menuError,
    isAddingItem,
    onSave,
}: MenuItemModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={editingMenuItem ? 'Edit Menu Item' : 'Add Menu Item'}
        >
            <form onSubmit={onSave} className="space-y-4">
                <Input
                    label="Item Name"
                    placeholder="e.g., Veg Thali"
                    value={menuForm.item_name}
                    onChange={(e) => setMenuForm({ ...menuForm, item_name: e.target.value })}
                    required
                />

                <Input
                    type="number"
                    step="0.01"
                    label="Price (₹)"
                    placeholder="e.g., 120.00"
                    value={menuForm.price}
                    onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })}
                    required
                />

                <div>
                    <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-1">
                        Description
                    </label>
                    <textarea
                        className="w-full px-3 py-2 rounded-lg border-2 border-[hsl(var(--border))] focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary))] focus:ring-opacity-20 transition-all"
                        rows={3}
                        placeholder="Describe your dish..."
                        value={menuForm.description}
                        onChange={(e) => setMenuForm({ ...menuForm, description: e.target.value })}
                    />
                </div>

                <div className="flex items-center gap-2">
                    <input
                        type="checkbox"
                        id="is_available"
                        checked={menuForm.is_available}
                        onChange={(e) => setMenuForm({ ...menuForm, is_available: e.target.checked })}
                        className="w-4 h-4 text-[hsl(var(--primary))] rounded focus:ring-2 focus:ring-[hsl(var(--primary))]"
                    />
                    <label htmlFor="is_available" className="text-sm text-[hsl(var(--foreground))]">
                        Available for order
                    </label>
                </div>

                {menuError && (
                    <p className="text-sm text-[hsl(var(--error))]">{menuError}</p>
                )}

                <div className="flex gap-2">
                    <Button type="submit" isLoading={isAddingItem} className="flex-1">
                        {editingMenuItem ? 'Update Item' : 'Add Item'}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        className="flex-1"
                    >
                        Cancel
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

export type { MenuFormData };
