/**
 * Frontend API for Supabase Edge Functions
 * Uses supabase.functions.invoke() for automatic auth handling
 */

import { supabase } from '../lib/supabase';
import { parseSSEStream } from '../utils/sse';
import type { ChatMessage, ChatResponse, Listing, IdealListing, ListingScore } from '../types';

export type { ChatResponse, Listing, IdealListing };

export interface ScoredListing {
    index: number;
    listing: Listing;
    score: number;
    reasoning: ListingScore;
}

// SSE Event types
export interface SSEInitEvent {
    type: 'init';
    total: number;
    idealListing: IdealListing;
    summary: string;
}

export interface SSEScoreEvent {
    type: 'score';
    match: ScoredListing;
}

export interface SSEDoneEvent {
    type: 'done';
}

export type SSEEvent = SSEInitEvent | SSEScoreEvent | SSEDoneEvent;

/**
 * Chat API - calls Edge Function with automatic auth
 */
export const chatApi = {
    /**
     * Send a chat message and get AI response
     */
    async sendMessage(
        message: string,
        history: ChatMessage[]
    ): Promise<ChatResponse> {
        const { data, error } = await supabase.functions.invoke('chat', {
            body: {
                message,
                conversation_history: history.map(m => ({
                    role: m.role,
                    content: m.content,
                })),
            },
        });

        if (error) throw new Error(error.message);
        return data as ChatResponse;
    },

    /**
     * Stream property matches (uses fetch for SSE support)
     * Note: supabase.functions.invoke doesn't support streaming yet,
     * so we use fetch with the session token
     */
    async findMatchesStream(
        conversation: ChatMessage[],
        onEvent: (event: SSEEvent) => void,
        excludeIds: string[] = [],
        limit: number = 10
    ): Promise<void> {
        const { data: { session } } = await supabase.auth.getSession();
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

        const response = await fetch(`${supabaseUrl}/functions/v1/match-stream`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session?.access_token || anonKey}`,
                'apikey': anonKey,
            },
            body: JSON.stringify({
                conversation: conversation.map(m => ({
                    role: m.role,
                    content: m.content,
                })),
                exclude_ids: excludeIds,
                limit,
                stream: true,
            }),
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: response.statusText }));
            throw new Error(error.error || `Error: ${response.status}`);
        }

        await parseSSEStream<SSEEvent>(response, onEvent);
    },
};

// Export for browse.ts
export { supabase };
