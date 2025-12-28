import { supabase } from '../lib/supabase';

export interface JourneyState {
    user_id: string;
    has_chatted: boolean;
    has_given_feedback: boolean;
    has_setup_alerts: boolean;
    feedback_count: number;
    last_browse_at?: string;
    created_at: string;
    updated_at: string;
}

export interface JourneyStateUpdate {
    has_chatted?: boolean;
    has_given_feedback?: boolean;
    has_setup_alerts?: boolean;
    last_browse_at?: string;
}

const DEFAULT_STATE: Omit<JourneyState, 'user_id' | 'created_at' | 'updated_at'> = {
    has_chatted: false,
    has_given_feedback: false,
    has_setup_alerts: false,
    feedback_count: 0,
};

export const journeyApi = {
    async getState(userId: string): Promise<JourneyState> {
        // Use maybeSingle to avoid 406 error when no rows exist
        const { data, error } = await supabase
            .from('user_journey_state')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            throw new Error(`Failed to fetch journey state: ${error.message}`);
        }

        // If no row exists, create one
        if (!data) {
            return this.ensureState(userId);
        }

        return data as JourneyState;
    },

    async ensureState(userId: string): Promise<JourneyState> {
        // Use upsert to avoid 409 conflict from race conditions
        const { data, error } = await supabase
            .from('user_journey_state')
            .upsert({ user_id: userId, ...DEFAULT_STATE }, { onConflict: 'user_id' })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to create journey state: ${error.message}`);
        }

        return data as JourneyState;
    },

    async updateState(userId: string, update: JourneyStateUpdate): Promise<JourneyState> {
        // Use upsert to handle both create and update
        const { data, error } = await supabase
            .from('user_journey_state')
            .upsert(
                { user_id: userId, ...DEFAULT_STATE, ...update, updated_at: new Date().toISOString() },
                { onConflict: 'user_id' }
            )
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to update journey state: ${error.message}`);
        }

        return data as JourneyState;
    },
};
