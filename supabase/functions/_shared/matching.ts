/**
 * Shared matching logic for Edge Functions
 * Used by match-for-alerts and send-email-alerts
 */

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { embed, scoreListing } from './openai.ts';
import { vectorSearch } from './vector_store.ts';
import { filterByIdeal, excludeByIds } from './filter.ts';
import type { IdealListing, Listing, ScoredListing } from './types.ts';

export interface MatchResult {
    matches: ScoredListing[];
    total: number;
}

export interface MatchOptions {
    userId?: string;  // If provided, exclude properties user has already seen
    limit?: number;
}

/**
 * Find matching listings based on search criteria
 * Optionally filters out properties the user has already liked/disliked
 */
export async function findMatches(
    supabase: SupabaseClient,
    searchCriteria: IdealListing,
    limitOrOptions: number | MatchOptions = 5
): Promise<MatchResult> {
    // Handle both old signature (limit: number) and new (options: MatchOptions)
    const options: MatchOptions = typeof limitOrOptions === 'number'
        ? { limit: limitOrOptions }
        : limitOrOptions;
    const { userId, limit = 5 } = options;

    // Build summary from search criteria
    const summary = buildSummary(searchCriteria);

    // Vector search (already filters by is_live = true)
    const queryEmbedding = await embed(summary);
    const candidates = await vectorSearch(supabase, queryEmbedding, 0.3, 50);

    // Filter by criteria
    let filtered = filterByIdeal(candidates, searchCriteria);

    // If userId provided, exclude properties user has already seen
    if (userId) {
        const { data: seenListings } = await supabase
            .from('user_listings')
            .select('property_id')
            .eq('user_id', userId);

        if (seenListings?.length) {
            const seenIds = seenListings.map((l) => l.property_id);
            filtered = excludeByIds(filtered, seenIds);
        }
    }

    // Score top candidates
    const toScore = filtered.slice(0, limit * 2);
    const scored = await scoreListings(toScore, summary, searchCriteria);

    // Sort and limit
    const matches = scored
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

    return { matches, total: matches.length };
}

/**
 * Build a search summary from criteria
 */
function buildSummary(criteria: IdealListing): string {
    const parts: string[] = [];

    if (criteria.location) parts.push(`Looking in ${criteria.location}`);
    if (criteria.max_rent) parts.push(`budget up to £${criteria.max_rent}`);
    if (criteria.target_location) parts.push(`commuting to ${criteria.target_location}`);
    if (criteria.pets_ok === 'Yes') parts.push('pets allowed');
    if (criteria.couples_ok === 'Yes') parts.push('couples welcome');
    if (criteria.bills_included === 'Yes') parts.push('bills included');
    if (criteria.property_type) parts.push(criteria.property_type);

    return parts.length > 0 ? parts.join(', ') : 'Looking for a room in London';
}

/**
 * Score listings against criteria
 */
async function scoreListings(
    listings: Listing[],
    summary: string,
    ideal: IdealListing
): Promise<ScoredListing[]> {
    const results = await Promise.all(
        listings.map(async (listing, index) => {
            try {
                const score = await scoreListing(summary, ideal, listing.summary, listing.image_urls);
                return { index, listing, score: score.overall_score, reasoning: score };
            } catch {
                return null;
            }
        })
    );
    return results.filter((r): r is ScoredListing => r !== null);
}
