/**
 * Match for Alerts Edge Function
 * Internal endpoint for finding matching listings based on search criteria.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { findMatches } from '../_shared/matching.ts';
import type { IdealListing } from '../_shared/types.ts';

interface MatchRequest {
    search_criteria: IdealListing;
    limit?: number;
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const { search_criteria, limit = 5 }: MatchRequest = await req.json();

        if (!search_criteria) {
            return new Response(
                JSON.stringify({ error: 'search_criteria is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const supabase = createClient(
            Deno.env.get('SUPABASE_URL')!,
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        );

        const result = await findMatches(supabase, search_criteria, limit);

        return new Response(
            JSON.stringify(result),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    } catch (error) {
        console.error('Match error:', error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
