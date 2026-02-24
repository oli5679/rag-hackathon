/**
 * Match Stream Edge Function
 * Consolidated endpoint for property matching (streaming + non-streaming)
 * Uses Supabase Vector (pgvector) for search
 * Includes freshness checking - stale listings are re-pulled before scoring
 */

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { embed, generateIdealListing, summarizeConversation, scoreListing } from '../_shared/openai.ts';
import { vectorSearch } from '../_shared/vector_store.ts';
import { filterByIdeal, excludeByIds } from '../_shared/filter.ts';
import { fetchListing, buildSummary } from '../_shared/scraping.ts';
import type { Message, IdealListing, Listing, ScoreResult } from '../_shared/types.ts';

// How old a listing can be before we re-check it (24 hours)
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

interface RecentFeedback {
    property_id: string;
    feedback_type: 'like' | 'dislike';
    dislike_reason?: string;
}

interface MatchRequest {
    conversation: Message[];
    exclude_ids?: string[];
    recent_feedback?: RecentFeedback[];
    limit?: number;
    stream?: boolean;
}

interface ScoredListing {
    index: number;
    listing: Listing;
    score: number;
    reasoning: ScoreResult;
}

/**
 * Check if a listing is stale (hasn't been checked in STALE_THRESHOLD_MS)
 */
function isStale(listing: Listing): boolean {
    if (!listing.last_checked_at) return true;
    const lastChecked = new Date(listing.last_checked_at).getTime();
    return Date.now() - lastChecked > STALE_THRESHOLD_MS;
}

/**
 * Check freshness of a listing and update it if stale
 * Returns null if the listing is no longer live
 */
async function checkAndRefreshListing(
    listing: Listing,
    supabase: SupabaseClient
): Promise<Listing | null> {
    // Fetch fresh data from SpareRoom
    const freshData = await fetchListing(listing.id);

    if (!freshData || !freshData.rent) {
        // Listing is no longer available - mark as not live
        await supabase
            .from('listings')
            .update({ is_live: false, last_checked_at: new Date().toISOString() })
            .eq('id', listing.id);
        return null;
    }

    // Update the listing in DB with fresh data
    const summaryText = buildSummary(freshData);
    await supabase
        .from('listings')
        .update({
            title: `${freshData.room_type || 'Room'} in ${freshData.location || 'London'}`,
            price: freshData.rent,
            location: freshData.location || '',
            summary: summaryText,
            json_data: freshData,
            images: freshData.images,
            is_live: true,
            last_checked_at: new Date().toISOString(),
        })
        .eq('id', listing.id);

    // Return updated listing object
    return {
        ...listing,
        title: `${freshData.room_type || 'Room'} in ${freshData.location || 'London'}`,
        price: freshData.rent,
        location: freshData.location || '',
        summary: summaryText,
        json_data: freshData as unknown as Record<string, unknown>,
        images: freshData.images,
        image_urls: freshData.images,
        last_checked_at: new Date().toISOString(),
        // Update derived fields
        postcode: freshData.postcode,
        available: freshData.available,
        bills_included: freshData.bills_included,
        couples_ok: freshData.couples_ok,
        deposit: freshData.deposit,
        detail: freshData.detail,
        furnishings: freshData.furnishings,
        gender: freshData.gender,
        living_room: freshData.living_room,
        minimum_term: freshData.minimum_term,
        occupation: freshData.occupation,
        num_flatmates: freshData.num_flatmates,
        parking: freshData.parking,
        pets_ok: freshData.pets_ok,
        property_type: freshData.property_type,
        room_type: freshData.room_type,
    };
}

/**
 * Build a feedback context string from recent user feedback
 */
function buildFeedbackContext(feedback: RecentFeedback[]): string {
    if (!feedback.length) return '';

    const likes = feedback.filter(f => f.feedback_type === 'like');
    const dislikes = feedback.filter(f => f.feedback_type === 'dislike');

    const parts: string[] = [];

    if (likes.length > 0) {
        parts.push(`User has liked ${likes.length} properties recently.`);
    }

    if (dislikes.length > 0) {
        const reasons = dislikes
            .filter(d => d.dislike_reason)
            .map(d => d.dislike_reason);

        const reasonCounts = reasons.reduce((acc, r) => {
            acc[r!] = (acc[r!] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        const topReasons = Object.entries(reasonCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 3)
            .map(([reason, count]) => `${reason.replace(/_/g, ' ')} (${count}x)`);

        if (topReasons.length > 0) {
            parts.push(`User frequently dislikes properties for: ${topReasons.join(', ')}.`);
        }
    }

    return parts.join(' ');
}

Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const {
            conversation,
            exclude_ids = [],
            recent_feedback = [],
            limit = 10,
            stream = true,
        }: MatchRequest = await req.json();

        if (!conversation?.length) {
            return new Response(
                JSON.stringify({ error: 'Conversation is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Create Supabase client
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!; // Use Anon key, RLS will handle access if policies exist
        const authHeader = req.headers.get('Authorization');

        const supabase = createClient(supabaseUrl, supabaseKey, {
            global: { headers: { Authorization: authHeader! } },
        });

        // Generate ideal listing + summary, then vector search + filter
        const [ideal, summary] = await Promise.all([
            generateIdealListing(conversation),
            summarizeConversation(conversation),
        ]);

        // Build feedback context to enhance scoring
        const feedbackContext = buildFeedbackContext(recent_feedback);
        const enhancedSummary = feedbackContext
            ? `${summary}\n\nUser feedback context: ${feedbackContext}`
            : summary;

        const queryEmbedding = await embed(summary);

        // Perform vector search using Supabase RPC
        const candidates = await vectorSearch(supabase, queryEmbedding, 0.5, 50); // Threshold 0.5, Limit 50 candidates
        console.log(`[DEBUG] Vector search returned ${candidates.length} candidates`);
        console.log(`[DEBUG] Ideal listing:`, JSON.stringify(ideal));

        let filtered = filterByIdeal(candidates, ideal);
        console.log(`[DEBUG] After filterByIdeal: ${filtered.length} listings`);

        filtered = excludeByIds(filtered, exclude_ids);
        console.log(`[DEBUG] After excludeByIds (excluding ${exclude_ids.length}): ${filtered.length} listings`);

        const toScore = filtered.slice(0, Math.min(limit * 2, filtered.length));
        console.log(`[DEBUG] Scoring ${toScore.length} listings`);

        // Non-streaming mode
        if (!stream) {
            const serviceSupabase = createClient(
                supabaseUrl,
                Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
            );
            const results = await scoreAll(toScore, enhancedSummary, ideal, serviceSupabase);
            const sorted = results.sort((a, b) => b.score - a.score).slice(0, limit);
            return new Response(
                JSON.stringify({ matches: sorted, total: sorted.length, idealListing: ideal, summary }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Streaming mode (SSE) with freshness checking
        const encoder = new TextEncoder();
        const serviceSupabase = createClient(
            supabaseUrl,
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        );

        const body = new ReadableStream({
            async start(controller) {
                const send = (data: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

                send({ type: 'init', total: toScore.length, idealListing: ideal, summary });

                const promises = toScore.map(async (listing, index) => {
                    try {
                        let currentListing = listing;

                        // Check if listing is stale and needs refreshing
                        if (isStale(listing)) {
                            console.log(`[FRESHNESS] Listing ${listing.id} is stale, refreshing...`);
                            const refreshed = await checkAndRefreshListing(listing, serviceSupabase);
                            if (!refreshed) {
                                // Listing is no longer live - send skip event
                                console.log(`[FRESHNESS] Listing ${listing.id} is no longer live, skipping`);
                                send({ type: 'skip', id: listing.id, reason: 'no_longer_available' });
                                return;
                            }
                            currentListing = refreshed;
                        }

                        const score = await scoreListing(enhancedSummary, ideal, currentListing.summary, currentListing.image_urls);
                        send({ type: 'score', match: { index, listing: currentListing, score: score.overall_score, reasoning: score } });
                    } catch (e) {
                        console.error(`Score error ${listing.id}:`, e);
                    }
                });

                await Promise.all(promises);
                send({ type: 'done' });
                controller.close();
            },
        });

        return new Response(body, {
            headers: {
                ...corsHeaders,
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
            },
        });
    } catch (error) {
        console.error('Match stream error:', error);
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});

async function scoreAll(
    listings: Listing[],
    summary: string,
    ideal: IdealListing,
    supabase: SupabaseClient
): Promise<ScoredListing[]> {
    const results = await Promise.all(
        listings.map(async (listing, index) => {
            try {
                let currentListing = listing;

                // Check if listing is stale and needs refreshing
                if (isStale(listing)) {
                    console.log(`[FRESHNESS] Listing ${listing.id} is stale, refreshing...`);
                    const refreshed = await checkAndRefreshListing(listing, supabase);
                    if (!refreshed) {
                        console.log(`[FRESHNESS] Listing ${listing.id} is no longer live, skipping`);
                        return null;
                    }
                    currentListing = refreshed;
                }

                const score = await scoreListing(summary, ideal, currentListing.summary, currentListing.image_urls);
                return { index, listing: currentListing, score: score.overall_score, reasoning: score } as ScoredListing;
            } catch {
                return null;
            }
        })
    );
    return results.filter((r): r is ScoredListing => r !== null);
}
