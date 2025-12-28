#!/usr/bin/env -S deno run --allow-net --allow-env --allow-read
/**
 * Bulk scraper for SpareRoom listings
 * Run with: deno run --allow-net --allow-env --allow-read scraping/scrape.ts --target 100
 *
 * Uses the same parsing logic as the check-listing edge function
 */

import { parse } from 'https://deno.land/std@0.208.0/flags/mod.ts';
import { load } from 'https://deno.land/std@0.208.0/dotenv/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Import shared scraping logic (relative path for Deno)
import {
    fetchAllListingIds,
    fetchListing,
    buildSummary,
    type ScrapedListing,
} from '../supabase/functions/_shared/scraping.ts';

// Load environment variables
const env = await load({ envPath: './supabase/functions/.env.local' });

const SUPABASE_URL = env.SUPABASE_URL || Deno.env.get('SUPABASE_URL') || 'http://127.0.0.1:54321';
const SUPABASE_KEY = env.SUPABASE_SERVICE_ROLE_KEY || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const OPENAI_API_KEY = env.OPENAI_API_KEY || Deno.env.get('OPENAI_API_KEY');

if (!SUPABASE_KEY || !OPENAI_API_KEY) {
    console.error('Missing required environment variables: SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY');
    Deno.exit(1);
}

/**
 * Generate embedding using OpenAI
 */
async function generateEmbedding(text: string): Promise<number[]> {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: text,
        }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.data[0].embedding;
}

/**
 * Generate embeddings in batches
 */
async function generateEmbeddings(texts: string[]): Promise<number[][]> {
    const batchSize = 100;
    const allEmbeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);
        console.log(`  Generating embeddings ${i + 1}-${Math.min(i + batchSize, texts.length)}/${texts.length}...`);

        const response = await fetch('https://api.openai.com/v1/embeddings', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${OPENAI_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'text-embedding-3-small',
                input: batch,
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`OpenAI API error: ${response.status} - ${error}`);
        }

        const data = await response.json();
        const embeddings = data.data.map((d: { embedding: number[] }) => d.embedding);
        allEmbeddings.push(...embeddings);
    }

    return allEmbeddings;
}

/**
 * Scrape listings with rate limiting
 */
async function scrapeListings(
    listingIds: string[],
    onProgress?: (done: number, total: number) => void
): Promise<ScrapedListing[]> {
    const listings: ScrapedListing[] = [];
    let failed = 0;

    for (let i = 0; i < listingIds.length; i++) {
        const id = listingIds[i];
        const listing = await fetchListing(id);

        if (listing && listing.rent) {
            listings.push(listing);
        } else {
            failed++;
        }

        onProgress?.(i + 1, listingIds.length);

        // Rate limit
        await new Promise(r => setTimeout(r, 500));
    }

    console.log(`\nScraped ${listings.length} listings (${failed} failed/no rent)`);
    return listings;
}

/**
 * Upsert listings to Supabase
 */
async function upsertToSupabase(listings: ScrapedListing[]): Promise<void> {
    console.log(`\nGenerating embeddings for ${listings.length} listings...`);

    // Build embedding texts (JSON for semantic richness)
    const texts = listings.map(l => JSON.stringify(l));
    const embeddings = await generateEmbeddings(texts);

    // Prepare records
    const records = listings.map((listing, i) => ({
        id: listing.flatshare_id,
        title: `${listing.room_type || 'Room'} in ${listing.location || 'London'}`,
        price: listing.rent || 0,
        location: listing.location || '',
        summary: buildSummary(listing),
        json_data: listing,
        images: listing.images,
        embedding: embeddings[i],
        is_live: true,
        last_checked_at: new Date().toISOString(),
    }));

    // Create Supabase client
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

    // Upsert in batches
    const batchSize = 50;
    console.log(`\nUpserting ${records.length} listings to Supabase...`);

    for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);
        const { error } = await supabase.from('listings').upsert(batch);

        if (error) {
            console.error(`Error upserting batch ${i / batchSize + 1}:`, error);
        } else {
            console.log(`  Upserted batch ${i / batchSize + 1}/${Math.ceil(records.length / batchSize)}`);
        }
    }

    console.log('Done!');
}

/**
 * Get existing listing IDs from database
 */
async function getExistingIds(): Promise<Set<string>> {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY!);

    const { data, error } = await supabase
        .from('listings')
        .select('id');

    if (error) {
        console.error('Error fetching existing IDs:', error);
        return new Set();
    }

    return new Set((data || []).map(r => r.id));
}

/**
 * Main function
 */
async function main() {
    const args = parse(Deno.args, {
        default: {
            target: 100,
            'skip-existing': true,
        },
        boolean: ['skip-existing'],
        alias: {
            t: 'target',
            s: 'skip-existing',
        },
    });

    const target = args.target as number;
    const skipExisting = args['skip-existing'] as boolean;

    console.log(`\n=== SpareRoom Bulk Scraper ===`);
    console.log(`Target: ${target} NEW listings`);
    console.log(`Skip existing: ${skipExisting}`);
    console.log(`Supabase URL: ${SUPABASE_URL}\n`);

    // Step 0: Get existing listing IDs from database
    let existingIds = new Set<string>();
    if (skipExisting) {
        console.log('Step 0: Fetching existing listing IDs from database...');
        existingIds = await getExistingIds();
        console.log(`  Found ${existingIds.size} existing listings in database\n`);
    }

    // Step 1: Collect NEW listing IDs (filtering out existing ones)
    console.log('Step 1: Fetching listing IDs from SpareRoom...');

    // Fetch more IDs than target to account for overlap
    const fetchTarget = skipExisting ? target + existingIds.size + 500 : target;
    const allIds = await fetchAllListingIds(fetchTarget, (collected, offset) => {
        console.log(`  Offset ${offset}: ${collected} IDs collected`);
    });

    // Filter out existing IDs
    const newIds = skipExisting
        ? allIds.filter(id => !existingIds.has(id))
        : allIds;

    const listingIds = newIds.slice(0, target);

    if (listingIds.length === 0) {
        console.error('No new listing IDs found!');
        Deno.exit(1);
    }

    console.log(`\nCollected ${allIds.length} total IDs, ${newIds.length} are new`);
    console.log(`Will scrape ${listingIds.length} new listings`);

    // Step 2: Fetch details for each listing
    console.log('\nStep 2: Scraping listing details...');
    const listings = await scrapeListings(listingIds, (done, total) => {
        if (done % 10 === 0 || done === total) {
            console.log(`  [${done}/${total}] scraped`);
        }
    });

    if (listings.length === 0) {
        console.error('No listings scraped!');
        Deno.exit(1);
    }

    // Step 3: Generate embeddings and upsert
    console.log('\nStep 3: Uploading to Supabase...');
    await upsertToSupabase(listings);
}

main().catch(console.error);
