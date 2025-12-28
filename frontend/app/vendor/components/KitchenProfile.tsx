'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { Vendor, MenuItem } from '@/lib/types';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import Modal from '@/components/ui/modal';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { Plus, Edit, Save } from 'lucide-react';
import AvailabilityManager from './AvailabilityManager';
import { useAuth } from '@/contexts/AuthContext';

export default function KitchenProfile() {
    const { isSynced } = useAuth();
    const [profile, setProfile] = useState<Vendor | null>(null);
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [isLoadingProfile, setIsLoadingProfile] = useState(true);
    const [isLoadingMenu, setIsLoadingMenu] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isAddingItem, setIsAddingItem] = useState(false);
    const [showMenuModal, setShowMenuModal] = useState(false);
    const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);

    // Profile form state
    const [businessName, setBusinessName] = useState('');
    const [address, setAddress] = useState('');
    const [serviceAreas, setServiceAreas] = useState('');
    const [lunchCutoffTime, setLunchCutoffTime] = useState('');
    const [dinnerCutoffTime, setDinnerCutoffTime] = useState('');
    const [profileError, setProfileError] = useState('');

    // Menu item form state
    const [menuForm, setMenuForm] = useState({
        item_name: '',
        price: '',
        description: '',
        is_available: true,
    });
    const [menuError, setMenuError] = useState('');

    // Load profile
    useEffect(() => {
        loadProfile();
        loadMenu();
    }, []);

    const loadProfile = async () => {
        try {
            const data = await api.vendor.getProfile();
            setProfile(data);
            setBusinessName(data.business_name || '');
            setAddress(data.address || '');
            setServiceAreas(data.service_areas?.join(', ') || '');
            setLunchCutoffTime(data.lunch_cutoff_time || '');
            setDinnerCutoffTime(data.dinner_cutoff_time || '');
        } catch (error) {
            console.error('Error loading profile:', error);
        } finally {
            setIsLoadingProfile(false);
        }
    };

    const loadMenu = async () => {
        try {
            const data = await api.vendor.getMenu();
            setMenuItems(data);
        } catch (error) {
            console.error('Error loading menu:', error);
        } finally {
            setIsLoadingMenu(false);
        }
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileError('');
        setIsSaving(true);

        try {
            const areas = serviceAreas.split(',').map(area => area.trim()).filter(Boolean);

            if (!businessName || !address || areas.length === 0) {
                setProfileError('Please fill in all fields');
                setIsSaving(false);
                return;
            }

            await api.vendor.updateProfile({
                business_name: businessName,
                address: address,
                service_areas: areas,
                lunch_cutoff_time: lunchCutoffTime || undefined,
                dinner_cutoff_time: dinnerCutoffTime || undefined,
            });

            await loadProfile();
            alert('Profile updated successfully!');
        } catch (error: any) {
            setProfileError(error.response?.data?.detail || 'Failed to update profile');
        } finally {
            setIsSaving(false);
        }
    };

    const handleAddMenuItem = () => {
        setEditingMenuItem(null);
        setMenuForm({
            item_name: '',
            price: '',
            description: '',
            is_available: true,
        });
        setShowMenuModal(true);
    };

    const handleEditMenuItem = (item: MenuItem) => {
        setEditingMenuItem(item);
        setMenuForm({
            item_name: item.item_name,
            price: item.price.toString(),
            description: item.description || '',
            is_available: item.is_available,
        });
        setShowMenuModal(true);
    };

    const handleSaveMenuItem = async (e: React.FormEvent) => {
        e.preventDefault();
        setMenuError('');
        setIsAddingItem(true);

        try {
            const price = parseFloat(menuForm.price);

            if (!menuForm.item_name || isNaN(price) || price <= 0) {
                setMenuError('Please provide valid item name and price');
                setIsAddingItem(false);
                return;
            }

            if (editingMenuItem) {
                // Update existing item
                await api.vendor.updateMenuItem(editingMenuItem.id, {
                    item_name: menuForm.item_name,
                    price,
                    description: menuForm.description || undefined,
                    is_available: menuForm.is_available,
                });
            } else {
                // Create new item
                await api.vendor.createMenuItem({
                    item_name: menuForm.item_name,
                    price,
                    description: menuForm.description || undefined,
                    is_available: menuForm.is_available,
                });
            }

            await loadMenu();
            setShowMenuModal(false);
        } catch (error: any) {
            setMenuError(error.response?.data?.detail || 'Failed to save menu item');
        } finally {
            setIsAddingItem(false);
        }
    };

    const toggleItemAvailability = async (item: MenuItem) => {
        try {
            await api.vendor.updateMenuItem(item.id, {
                is_available: !item.is_available,
            });
            await loadMenu();
        } catch (error) {
            console.error('Error updating item:', error);
        }
    };

    if (isLoadingProfile) {
        return <div className="text-center py-8">Loading profile...</div>;
    }

    return (
        <div className="space-y-8">
            {/* Profile Section */}
            <Card>
                <CardHeader>
                    <CardTitle>Kitchen Profile</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                        <Input
                            label="Business Name"
                            placeholder="e.g., My Kitchen"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            required
                        />

                        <Input
                            label="Address"
                            placeholder="Your kitchen address"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            required
                        />

                        <Input
                            label="Service Areas (Pincodes)"
                            placeholder="e.g., 110001, 110002, 110003"
                            value={serviceAreas}
                            onChange={(e) => setServiceAreas(e.target.value)}
                            helperText="Enter comma-separated pincodes"
                            required
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                type="time"
                                label="Lunch Cutoff Time"
                                value={lunchCutoffTime}
                                onChange={(e) => setLunchCutoffTime(e.target.value)}
                                helperText="Orders accepted until this time"
                            />

                            <Input
                                type="time"
                                label="Dinner Cutoff Time"
                                value={dinnerCutoffTime}
                                onChange={(e) => setDinnerCutoffTime(e.target.value)}
                                helperText="Orders accepted until this time"
                            />
                        </div>

                        {profileError && (
                            <p className="text-sm text-[hsl(var(--error))]">{profileError}</p>
                        )}

                        <Button type="submit" isLoading={isSaving}>
                            <Save className="w-4 h-4 mr-2" />
                            Save Profile
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {/* Menu Section */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>Menu Items</CardTitle>
                        <Button onClick={handleAddMenuItem}>
                            <Plus className="w-4 h-4 mr-2" />
                            Add Item
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoadingMenu ? (
                        <div className="text-center py-8">Loading menu...</div>
                    ) : menuItems.length === 0 ? (
                        <div className="text-center py-12 text-[hsl(var(--muted-foreground))]">
                            <p>No menu items yet. Add your first item!</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {menuItems.map((item) => (
                                <div
                                    key={item.id}
                                    className="group relative overflow-hidden rounded-2xl bg-zinc-900 p-5 transition-all duration-300 hover:shadow-lg hover:shadow-black/50"
                                >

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
                                                onClick={() => handleEditMenuItem(item)}
                                            >
                                                <Edit className="w-4 h-4 mr-1.5" />
                                                Edit
                                            </Button>

                                            <Button
                                                size="sm"
                                                className={item.is_available
                                                    ? "flex-1 sm:flex-none h-9 px-4 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white border-0 transition-all duration-300 font-medium"
                                                    : "flex-1 sm:flex-none h-9 px-4 rounded-xl bg-gradient-to-r from-[hsl(var(--primary))] to-emerald-600 text-white shadow-lg shadow-[hsl(var(--primary))]/20 hover:shadow-[hsl(var(--primary))]/40 border-0 transition-all duration-300 font-medium"}
                                                onClick={() => toggleItemAvailability(item)}
                                            >
                                                {item.is_available ? 'Disable' : 'Enable'}
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Availability Section */}
            <AvailabilityManager />

            {/* Menu Item Modal */}
            <Modal
                isOpen={showMenuModal}
                onClose={() => setShowMenuModal(false)}
                title={editingMenuItem ? 'Edit Menu Item' : 'Add Menu Item'}
            >
                <form onSubmit={handleSaveMenuItem} className="space-y-4">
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
                            onClick={() => setShowMenuModal(false)}
                            className="flex-1"
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
