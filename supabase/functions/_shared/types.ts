/**
 * Shared types for Supabase Edge Functions
 *
 * Database types are derived from supabase.ts where possible.
 * Custom types are used for OpenAI/business logic concepts.
 */

// ============ Database-derived types ============

// Listing from match_listings RPC (mirrors DB return type)
export interface Listing {
    id: string;
    title: string;
    price: number;
    location: string;
    summary: string;
    images: string[];
    json_data: Record<string, unknown>;
    similarity?: number;
    last_checked_at?: string | null;
    // Derived fields (parsed from json_data)
    postcode?: string;
    imageUrl?: string;
    image_urls?: string[];
    url?: string;
    available?: string;
    bills_included?: string;
    couples_ok?: string;
    deposit?: number;
    detail?: string;
    furnishings?: string;
    gender?: string;
    living_room?: string;
    minimum_term?: string;
    occupation?: string;
    num_flatmates?: number;
    parking?: string;
    pets_ok?: string;
    property_type?: string;
    room_type?: string;
}

// Email alert row type
export interface EmailAlert {
    id: string;
    user_id: string;
    enabled: boolean;
    cron_pattern: string;
    timezone: string;
    search_criteria: Record<string, unknown> | null;
    last_run_at: string | null;
    last_sent_at: string | null;
    sent_count: number;
}

// Profile row type
export interface Profile {
    id: string;
    email: string;
}

// ============ OpenAI/Business logic types ============

// Chat message
export interface Message {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

// Extracted rule from conversation
export interface Rule {
    field: string;
    value: string | number | boolean;
    unit?: string;
}

// Ideal listing criteria (used for filtering/matching)
export interface IdealListing {
    available?: string | null;
    bills_included?: string | null;
    couples_ok?: string | null;
    deposit?: number | null;
    detail?: string | null;
    furnishings?: string | null;
    gender?: string | null;
    living_room?: string | null;
    location?: string | null;
    minimum_term?: string | null;
    occupation?: string | null;
    parking?: string | null;
    pets_ok?: string | null;
    postcode?: string | null;
    property_type?: string | null;
    max_rent?: number | null;
    min_rent?: number | null;
    target_location?: string | null;
    max_commute?: string | null;
    min_tenancy_months?: number | null;
}

// Score result from OpenAI scoring
export interface ScoreResult {
    location_match: { reasoning: string; score: number };
    price_match: { reasoning: string; score: number };
    tenancy_match: { reasoning: string; score: number };
    amenities_match: { reasoning: string; score: number };
    visual_quality: { reasoning: string; score: number };
    overall_reasoning: string;
    overall_score: number;
}

// Scored listing (listing + score)
export interface ScoredListing {
    index: number;
    listing: Listing;
    score: number;
    reasoning: ScoreResult;
}

// ============ SSE Event types ============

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

export interface SSESkipEvent {
    type: 'skip';
    id: string;
    reason: 'no_longer_available' | 'error';
}

export interface SSEDoneEvent {
    type: 'done';
}

export type SSEEvent = SSEInitEvent | SSEScoreEvent | SSESkipEvent | SSEDoneEvent;
