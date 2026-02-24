// Re-export Supabase generated types
export type { Database } from './supabase';

// Supabase table types (will be regenerated after schema update)
import type { Database } from './supabase';

export type Profile = Database['public']['Tables']['profiles']['Row'];

export type EmailAlert = Database['public']['Tables']['email_alerts']['Row'];
export type EmailAlertInsert = Database['public']['Tables']['email_alerts']['Insert'];

// Application types

export type MessageRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  role: MessageRole;
  content: string;
}

export interface Listing {
  id: string;
  title: string;
  price: number;
  priceLabel?: string;
  location: string;
  postcode?: string;
  summary: string;
  url: string;
  imageUrl?: string;
  image_urls?: string[];
  available?: string;
  bills_included?: string;
  couples_ok?: boolean | string;
  pets_ok?: boolean | string;
  parking?: boolean | string;
  property_type?: string;
  room_type?: string;
  furnishings?: string;
}

export interface ListingWithScore extends Listing {
  score?: number;
  reasoning?: string;
}

export interface ListingScore {
  location_match: number;
  price_match: number;
  amenities_match: number;
  visual_quality: number;
  tenancy_match?: number;
  overall_score: number;
  overall_reasoning?: string;
}

export interface IdealListing {
  location?: string;
  target_location?: string;
  max_rent?: number;
  min_rent?: number;
  pets_ok?: string;
  couples_ok?: string;
  bills_included?: string;
  parking?: string;
  property_type?: string;
  furnishings?: string;
  max_commute?: number;
}

// API types

export interface Rule {
  field: string;
  value: string | number | boolean;
  unit?: string;
}

export interface ChatResponse {
  assistantMessage: string;
  searchSuggested: boolean;
  hardRules: Rule[];
}

export interface StreamInitEvent {
  type: 'init';
  total: number;
  idealListing: IdealListing;
  summary: string;
}

export interface StreamScoreEvent {
  type: 'score';
  match: {
    index: number;
    listing: Listing;
    score: number;
    reasoning: ListingScore;
  };
}

export interface StreamDoneEvent {
  type: 'done';
}

export type StreamEvent = StreamInitEvent | StreamScoreEvent | StreamDoneEvent;
