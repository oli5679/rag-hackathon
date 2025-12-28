import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { journeyApi, JourneyState, JourneyStateUpdate } from '../api/journey';

export type JourneyStep = 'chat' | 'feedback' | 'alerts' | 'complete';

export function useJourneyState() {
    const { user } = useAuth();
    const [state, setState] = useState<JourneyState | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchState = useCallback(async () => {
        if (!user?.id) {
            setState(null);
            return;
        }

        setLoading(true);
        setError(null);
        try {
            const data = await journeyApi.getState(user.id);
            setState(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch journey state');
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    const updateState = useCallback(async (update: JourneyStateUpdate) => {
        if (!user?.id) {
            throw new Error('Must be logged in to update journey state');
        }

        setLoading(true);
        setError(null);
        try {
            const data = await journeyApi.updateState(user.id, update);
            setState(data);
            return data;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to update journey state');
            throw err;
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    // Fetch state when user logs in
    useEffect(() => {
        if (user) {
            fetchState();
        } else {
            setState(null);
        }
    }, [user, fetchState]);

    // Journey state helpers
    const isFirstTime = useCallback(() => {
        if (!state) return true;
        return !state.has_chatted || !state.has_given_feedback || !state.has_setup_alerts;
    }, [state]);

    const getCurrentStep = useCallback((): JourneyStep => {
        if (!state) return 'chat';
        if (!state.has_chatted) return 'chat';
        if (!state.has_given_feedback) return 'feedback';
        if (!state.has_setup_alerts) return 'alerts';
        return 'complete';
    }, [state]);

    const getNextStep = useCallback((): JourneyStep | null => {
        const current = getCurrentStep();
        if (current === 'chat') return 'feedback';
        if (current === 'feedback') return 'alerts';
        if (current === 'alerts') return 'complete';
        return null;
    }, [getCurrentStep]);

    const isComplete = useCallback(() => {
        return getCurrentStep() === 'complete';
    }, [getCurrentStep]);

    return {
        state,
        loading,
        error,
        fetchState,
        updateState,
        isFirstTime,
        getCurrentStep,
        getNextStep,
        isComplete,
    };
}
