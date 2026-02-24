/**
 * Chat Edge Function
 * Uses Deno.serve() pattern per Supabase docs
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { extractRules, generateResponse } from '../_shared/openai.ts';
import type { Message } from '../_shared/types.ts';

interface ChatRequest {
    message: string;
    conversation_history: Message[];
}

Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const { message, conversation_history }: ChatRequest = await req.json();

        if (!message) {
            return new Response(
                JSON.stringify({ error: 'Message is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Build full conversation for rule extraction
        const fullConversation: Message[] = [
            ...conversation_history,
            { role: 'user', content: message },
        ];

        // Extract all user text for rule extraction
        const allUserText = fullConversation
            .filter((m) => m.role === 'user')
            .map((m) => m.content)
            .join(' ');

        // Extract rules and generate response
        const rules = await extractRules(allUserText, []);
        const { response: assistantMessage, searchSuggested } = await generateResponse(
            message,
            conversation_history,
            rules
        );

        // Update journey state if first message & authenticated
        const authHeader = req.headers.get('Authorization');
        if (conversation_history.length === 0 && authHeader) {
            try {
                const supabase = createClient(
                    Deno.env.get('SUPABASE_URL')!,
                    Deno.env.get('SUPABASE_ANON_KEY')!,
                    { global: { headers: { Authorization: authHeader } } }
                );
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    await supabase.from('user_journey_state').upsert({ user_id: user.id, has_chatted: true });
                }
            } catch (e) {
                console.error('Journey state update failed:', e);
            }
        }

        return new Response(
            JSON.stringify({
                assistantMessage,
                searchSuggested,
                hardRules: rules,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    } catch (error) {
        console.error('Chat error:', error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
