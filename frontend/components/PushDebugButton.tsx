'use client';

import React, { useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { refreshPushSubscription } from '@/lib/push-notifications';

interface DiagResult {
    step?: string;
    summary?: string;
    subscriptions_count?: number;
    push_results?: Array<{
        status?: string;
        http_status?: number;
        diagnosis?: string;
        error?: string;
        device_type?: string;
    }>;
    error?: string;
    [key: string]: unknown;
}

/**
 * Temporary debug component for testing push notifications.
 * Shows push subscription status and allows testing.
 * 
 * Remove this component after debugging is complete.
 */
export function PushDebugButton() {
    const { isAuthenticated } = useAuth();
    const [status, setStatus] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<DiagResult | null>(null);

    const handleRefreshAndTest = useCallback(async () => {
        if (!isAuthenticated) {
            setStatus('Not authenticated');
            return;
        }

        setIsLoading(true);
        setStatus('Step 1/3: Refreshing push subscription...');
        setResult(null);

        try {
            // Step 1: Force-refresh subscription
            const refreshed = await refreshPushSubscription();
            if (!refreshed) {
                setStatus('❌ Failed to refresh subscription. Check notification permissions.');
                setIsLoading(false);
                return;
            }
            setStatus('Step 2/3: Subscription refreshed! Sending test push...');

            // Wait a moment for backend to process
            await new Promise(r => setTimeout(r, 1000));

            // Step 2: Hit the test endpoint
            const { apiClient } = await import('@/src/lib/api/client');
            const response = await apiClient.post('/push/test');
            const data = response.data as DiagResult;
            setResult(data);

            // Step 3: Show result
            if (data.summary) {
                setStatus(`✅ ${data.summary}`);
            } else if (data.error) {
                setStatus(`❌ ${data.error}`);
            } else {
                setStatus('Test complete - check results');
            }
        } catch (error) {
            setStatus(`❌ Error: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            setIsLoading(false);
        }
    }, [isAuthenticated]);

    if (!isAuthenticated) return null;

    return (
        <div style={{
            position: 'fixed',
            bottom: '80px',
            right: '16px',
            zIndex: 9999,
            background: '#1a1a2e',
            borderRadius: '12px',
            padding: '12px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
            border: '1px solid rgba(255,255,255,0.1)',
            maxWidth: '320px',
            fontSize: '12px',
            color: '#e0e0e0',
        }}>
            <button
                onClick={handleRefreshAndTest}
                disabled={isLoading}
                style={{
                    background: isLoading ? '#333' : '#10B981',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '10px 16px',
                    fontSize: '14px',
                    fontWeight: 'bold',
                    cursor: isLoading ? 'not-allowed' : 'pointer',
                    width: '100%',
                }}
            >
                {isLoading ? '⏳ Testing...' : '🔔 Test Push Notification'}
            </button>

            {status && (
                <div style={{ marginTop: '8px', wordBreak: 'break-word' }}>
                    {status}
                </div>
            )}

            {result?.push_results && (
                <div style={{ marginTop: '8px' }}>
                    {result.push_results.map((r, i) => (
                        <div key={i} style={{
                            background: r.status === 'success' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            marginTop: '4px',
                            fontSize: '11px',
                        }}>
                            {r.device_type}: {r.status === 'success' ? `✅ HTTP ${r.http_status}` : `❌ ${r.diagnosis || r.error?.substring(0, 80)}`}
                        </div>
                    ))}
                    <div style={{ marginTop: '4px', color: '#888' }}>
                        Subs: {result.subscriptions_count} | {result.summary}
                    </div>
                </div>
            )}
        </div>
    );
}
