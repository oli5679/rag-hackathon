/**
 * Vector store client for Supabase Edge Functions
 * Uses Supabase RPC to perform similarity search on the listings table
 */

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import type { Listing } from './types.ts';

interface MatchListingsResult {
    id: string;
    title: string;
    price: number;
    location: string;
    summary: string;
    images: unknown[];
    json_data: Record<string, unknown>;
    similarity: number;
    last_checked_at: string | null;
}

/**
 * Execute vector search using Supabase RPC
 */
export async function vectorSearch(
    supabase: SupabaseClient,
    queryEmbedding: number[],
    matchThreshold = 0.3,
    matchCount = 50
): Promise<Listing[]> {
    const { data, error } = await supabase.rpc('match_listings', {
        query_embedding: queryEmbedding,
        match_threshold: matchThreshold,
        match_count: matchCount,
    });

    if (error) {
        console.error('Vector search error:', error);
        throw new Error(`Vector search failed: ${error.message}`);
    }

    return (data as MatchListingsResult[]).map(parseResult);
}

/**
 * Parse RPC result into Listing
 */
function parseResult(row: MatchListingsResult): Listing {
    const data = row.json_data || {};
    const images = Array.isArray(row.images) ? row.images.map(String) : [];

    return {
        id: row.id,
        title: row.title,
        price: row.price,
        location: row.location,
        summary: row.summary,
        images,
        json_data: data,
        similarity: row.similarity,
        last_checked_at: row.last_checked_at,
        // Derived fields from json_data
        postcode: data.postcode as string,
        imageUrl: images[0] || undefined,
        image_urls: images,
        url: `https://spareroom.co.uk/flatshare/flatshare_detail.pl?flatshare_id=${row.id}`,
        available: data.available as string,
        bills_included: data.bills_included as string,
        couples_ok: data.couples_ok as string,
        deposit: data.deposit as number,
        detail: data.detail as string,
        furnishings: data.furnishings as string,
        gender: data.gender as string,
        living_room: data.living_room as string,
        minimum_term: data.minimum_term as string,
        occupation: data.occupation as string,
        num_flatmates: data.num_flatmates as number,
        parking: data.parking as string,
        pets_ok: data.pets_ok as string,
        property_type: data.property_type as string,
        room_type: data.room_type as string,
    };
}
