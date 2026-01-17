'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { Vendor, MenuItem } from '@/src/types';
import { useAuth } from '@/contexts/AuthContext';

// Import extracted components
import { ProfileForm } from './ProfileForm';
import { MenuList } from './MenuList';
import { MenuItemModal, type MenuFormData } from './MenuItemModal';
import { AvailabilityManager } from '../availability';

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
    const [menuForm, setMenuForm] = useState<MenuFormData>({
        item_name: '',
        price: '',
        description: '',
        is_available: true,
    });
    const [menuError, setMenuError] = useState('');

    useEffect(() => {
        if (isSynced) {
            loadProfile();
            loadMenu();
        }
    }, [isSynced]);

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
        } catch (error: unknown) {
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || (error as Error)?.message
                || 'Failed to update profile';
            setProfileError(errorMessage);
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
                await api.vendor.updateMenuItem(editingMenuItem.id, {
                    item_name: menuForm.item_name,
                    price,
                    description: menuForm.description || undefined,
                    is_available: menuForm.is_available,
                });
            } else {
                await api.vendor.createMenuItem({
                    item_name: menuForm.item_name,
                    price,
                    description: menuForm.description || undefined,
                    is_available: menuForm.is_available,
                });
            }

            await loadMenu();
            setShowMenuModal(false);
        } catch (error: unknown) {
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || (error as Error)?.message
                || 'Failed to save menu item';
            setMenuError(errorMessage);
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
            <ProfileForm
                profile={profile}
                businessName={businessName}
                setBusinessName={setBusinessName}
                address={address}
                setAddress={setAddress}
                serviceAreas={serviceAreas}
                setServiceAreas={setServiceAreas}
                lunchCutoffTime={lunchCutoffTime}
                setLunchCutoffTime={setLunchCutoffTime}
                dinnerCutoffTime={dinnerCutoffTime}
                setDinnerCutoffTime={setDinnerCutoffTime}
                profileError={profileError}
                isSaving={isSaving}
                onSave={handleSaveProfile}
            />

            {/* Menu Section */}
            <MenuList
                menuItems={menuItems}
                isLoading={isLoadingMenu}
                onAddItem={handleAddMenuItem}
                onEditItem={handleEditMenuItem}
                onToggleAvailability={toggleItemAvailability}
            />

            {/* Availability Section */}
            <AvailabilityManager />

            {/* Menu Item Modal */}
            <MenuItemModal
                isOpen={showMenuModal}
                onClose={() => setShowMenuModal(false)}
                editingMenuItem={editingMenuItem}
                menuForm={menuForm}
                setMenuForm={setMenuForm}
                menuError={menuError}
                isAddingItem={isAddingItem}
                onSave={handleSaveMenuItem}
            />
        </div>
    );
}
