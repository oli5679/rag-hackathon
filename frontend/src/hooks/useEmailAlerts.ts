import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { journeyApi } from '../api/journey';

export interface EmailAlert {
    id: string;
    user_id: string;
    enabled: boolean;
    search_criteria: Record<string, unknown> | null;
    last_sent_at: string | null;
    sent_count: number;
    created_at: string;
}

interface UseEmailAlertsReturn {
    alert: EmailAlert | null;
    loading: boolean;
    saving: boolean;
    error: Error | null;
    isEnabled: boolean;
    saveAlert: (enabled: boolean, searchCriteria?: Record<string, unknown>) => Promise<{ error: Error | null }>;
    deleteAlert: () => Promise<{ error: Error | null }>;
}

export function useEmailAlerts(): UseEmailAlertsReturn {
    const { user } = useAuth();
    const [alert, setAlert] = useState<EmailAlert | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const loadAlert = useCallback(async () => {
        if (!user) {
            setAlert(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);

        const { data, error: fetchError } = await supabase
            .from('email_alerts')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();

        if (fetchError) {
            setError(fetchError);
        } else {
            setAlert(data as EmailAlert | null);
        }
        setLoading(false);
    }, [user]);

    useEffect(() => {
        loadAlert();
    }, [loadAlert]);

    const saveAlert = useCallback(async (
        enabled: boolean,
        searchCriteria?: Record<string, unknown>
    ): Promise<{ error: Error | null }> => {
        if (!user) {
            return { error: new Error('Not authenticated') };
        }

        setSaving(true);
        setError(null);

        const alertData = {
            user_id: user.id,
            enabled,
            ...(searchCriteria && { search_criteria: searchCriteria }),
        };

        const { error: upsertError } = await supabase
            .from('email_alerts')
            .upsert(alertData, { onConflict: 'user_id' });

        if (upsertError) {
            setError(upsertError);
            setSaving(false);
            return { error: upsertError };
        }

        // Update journey state if enabling alerts
        if (enabled && user.id) {
            try {
                await journeyApi.updateState(user.id, { has_setup_alerts: true });
            } catch (err) {
                console.error('Failed to update journey state:', err);
            }
        }

        await loadAlert();
        setSaving(false);
        return { error: null };
    }, [user, loadAlert]);

    const deleteAlert = useCallback(async (): Promise<{ error: Error | null }> => {
        if (!user) {
            return { error: new Error('Not authenticated') };
        }

        const { error: deleteError } = await supabase
            .from('email_alerts')
            .delete()
            .eq('user_id', user.id);

        if (deleteError) {
            setError(deleteError);
            return { error: deleteError };
        }

        setAlert(null);
        return { error: null };
    }, [user]);

    return {
        alert,
        loading,
        saving,
        error,
        isEnabled: alert?.enabled ?? false,
        saveAlert,
        deleteAlert,
    };
}
