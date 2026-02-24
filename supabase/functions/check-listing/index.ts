/**
 * Check Listing Edge Function
 * Fetches/refreshes a single SpareRoom listing
 * Used for freshness checks and on-demand updates
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { embed } from '../_shared/openai.ts';
import { fetchListing, buildSummary, type ScrapedListing } from '../_shared/scraping.ts';

interface CheckRequest {
    listing_id: string;
    update_db?: boolean; // If true, updates the listing in DB
}

interface CheckResponse {
    id: string;
    is_live: boolean;
    listing?: ScrapedListing;
    updated?: boolean;
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const { listing_id, update_db = true }: CheckRequest = await req.json();

        if (!listing_id) {
            return new Response(
                JSON.stringify({ error: 'listing_id is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Fetch the listing from SpareRoom
        const listing = await fetchListing(listing_id);
        const isLive = listing !== null && listing.rent !== undefined;

        const response: CheckResponse = {
            id: listing_id,
            is_live: isLive,
            listing: listing ?? undefined,
        };

        // Update database if requested
        if (update_db) {
            const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
            const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
            const supabase = createClient(supabaseUrl, supabaseKey);

            if (isLive && listing) {
                // Generate new embedding for updated listing
                const summaryText = buildSummary(listing);
                const embedding = await embed(JSON.stringify(listing));

                const { error } = await supabase
                    .from('listings')
                    .upsert({
                        id: listing.flatshare_id,
                        title: `${listing.room_type || 'Room'} in ${listing.location || 'London'}`,
                        price: listing.rent || 0,
                        location: listing.location || '',
                        summary: summaryText,
                        json_data: listing,
                        images: listing.images,
                        embedding,
                        is_live: true,
                        last_checked_at: new Date().toISOString(),
                    });

                if (error) {
                    console.error('DB update error:', error);
                } else {
                    response.updated = true;
                }
            } else {
                // Mark as not live
                const { error } = await supabase
                    .from('listings')
                    .update({
                        is_live: false,
                        last_checked_at: new Date().toISOString(),
                    })
                    .eq('id', listing_id);

                if (error) {
                    console.error('DB update error:', error);
                } else {
                    response.updated = true;
                }
            }
        }

        return new Response(
            JSON.stringify(response),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    } catch (error) {
        console.error('Check listing error:', error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
