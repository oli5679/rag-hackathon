/**
 * Browse API - streaming property matches with feedback integration
 */

import { supabase } from './functions';
import { parseSSEStream } from '../utils/sse';
import type { ChatMessage } from '../types';
import type { SSEEvent } from './functions';

export interface RecentFeedback {
    property_id: string;
    feedback_type: 'like' | 'dislike';
    dislike_reason?: string;
}

/**
 * Stream browse mode matches with exclusions and feedback context
 */
export async function streamBrowseMatches(
    conversation: ChatMessage[],
    excludeIds: string[],
    recentFeedback: RecentFeedback[],
    onEvent: (event: SSEEvent) => void,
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
            conversation: conversation.map(m => ({ role: m.role, content: m.content })),
            exclude_ids: excludeIds,
            recent_feedback: recentFeedback,
            limit,
            stream: true,
        }),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: response.statusText }));
        throw new Error(error.error || `Error: ${response.status}`);
    }

    await parseSSEStream<SSEEvent>(response, onEvent);
}
