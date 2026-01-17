'use client';

import React from 'react';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Save } from 'lucide-react';
import type { Vendor } from '@/src/types';

interface ProfileFormProps {
    profile: Vendor | null;
    businessName: string;
    setBusinessName: (value: string) => void;
    address: string;
    setAddress: (value: string) => void;
    serviceAreas: string;
    setServiceAreas: (value: string) => void;
    lunchCutoffTime: string;
    setLunchCutoffTime: (value: string) => void;
    dinnerCutoffTime: string;
    setDinnerCutoffTime: (value: string) => void;
    profileError: string;
    isSaving: boolean;
    onSave: (e: React.FormEvent) => void;
}

export function ProfileForm({
    profile,
    businessName,
    setBusinessName,
    address,
    setAddress,
    serviceAreas,
    setServiceAreas,
    lunchCutoffTime,
    setLunchCutoffTime,
    dinnerCutoffTime,
    setDinnerCutoffTime,
    profileError,
    isSaving,
    onSave,
}: ProfileFormProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Kitchen Profile</CardTitle>
                {profile && (
                    <p className="text-sm text-muted-foreground mt-1">
                        Managing profile for: <span className="font-semibold text-primary">{profile.business_name}</span>
                    </p>
                )}
            </CardHeader>
            <CardContent>
                <form onSubmit={onSave} className="space-y-4">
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
    );
}
