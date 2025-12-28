/**
 * Shared scraping logic for SpareRoom listings
 * Used by scrape-listings function and freshness checks
 */

// SpareRoom request headers
const HEADERS = {
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-GB,en;q=0.9',
    'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

const SPAREROOM_BASE = 'https://www.spareroom.co.uk';

export interface ScrapedListing {
    flatshare_id: string;
    room_type?: string;
    rent?: number;
    location?: string;
    postcode?: string;
    detail?: string;
    available?: string;
    bills_included?: string;
    couples_ok?: string;
    deposit?: number;
    furnishings?: string;
    gender?: string;
    living_room?: string;
    minimum_term?: string;
    occupation?: string;
    num_flatmates?: number;
    parking?: string;
    pets_ok?: string;
    property_type?: string;
    images: string[];
}

export interface FreshnessResult {
    id: string;
    is_live: boolean;
    updated_listing?: ScrapedListing;
}

/**
 * Build SpareRoom listing URL from ID
 */
export function buildListingUrl(flatshareId: string): string {
    return `${SPAREROOM_BASE}/flatshare/flatshare_detail.pl?flatshare_id=${flatshareId}`;
}

/**
 * Fetch listing IDs from a single SpareRoom search results page
 */
export async function fetchListingIdsPage(offset = 0): Promise<string[]> {
    const params = new URLSearchParams({
        offset: String(offset),
        sort_by: 'by_day',
        mode: 'list',
        flatshare_type: 'offered',
        location_type: 'area',
        search_results: '/flatshare/london',
    });

    const response = await fetch(
        `${SPAREROOM_BASE}/flatshare/london?${params}`,
        { headers: HEADERS }
    );

    if (!response.ok) {
        throw new Error(`Failed to fetch listings page: ${response.status}`);
    }

    const html = await response.text();

    // Extract flatshare IDs using regex
    const matches = html.matchAll(/flatshare_id=(\d+)/g);
    const ids = [...matches].map(m => m[1]);

    // Deduplicate while preserving order
    return [...new Set(ids)];
}

/**
 * Fetch all listing IDs by paginating through search results
 */
export async function fetchAllListingIds(
    target = 1000,
    onProgress?: (collected: number, offset: number) => void
): Promise<string[]> {
    const allIds = new Set<string>();
    let offset = 0;
    const pageSize = 10;
    const maxEmptyPages = 3;
    let emptyCount = 0;

    while (allIds.size < target) {
        try {
            const pageIds = await fetchListingIdsPage(offset);
            const newIds = pageIds.filter(id => !allIds.has(id));

            if (newIds.length === 0) {
                emptyCount++;
                if (emptyCount >= maxEmptyPages) break;
            } else {
                emptyCount = 0;
                newIds.forEach(id => allIds.add(id));
                onProgress?.(allIds.size, offset);
            }

            offset += pageSize;

            // Rate limit
            await new Promise(r => setTimeout(r, 300));
        } catch (e) {
            console.error(`Error at offset ${offset}:`, e);
            offset += pageSize;
        }
    }

    return [...allIds].slice(0, target);
}

/**
 * Parse listing HTML into structured data
 */
export function parseListing(html: string, flatshareId: string): ScrapedListing | null {
    const listing: ScrapedListing = {
        flatshare_id: flatshareId,
        images: [],
    };

    // Check if listing is no longer available
    if (html.includes('This ad is no longer available') ||
        html.includes('no longer available') ||
        html.includes('Sorry, this flatshare is no longer available')) {
        return null;
    }

    // Description - find <p class="detaildesc">
    const descMatch = html.match(/<p[^>]*class="detaildesc"[^>]*>([\s\S]*?)<\/p>/i);
    if (descMatch) {
        listing.detail = descMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    // Key features (property type, location, postcode)
    const keyFeaturesMatch = html.match(/<ul[^>]*class="key-features"[^>]*>([\s\S]*?)<\/ul>/i);
    if (keyFeaturesMatch) {
        const featureMatches = keyFeaturesMatch[1].matchAll(/<li[^>]*class="key-features__feature"[^>]*>([\s\S]*?)<\/li>/gi);
        const features = [...featureMatches].map(m => m[1].replace(/<[^>]+>/g, '').trim());

        if (features[0]) listing.property_type = features[0];
        if (features[1]) listing.location = features[1];
        if (features[2]) {
            const postcodeMatch = features[2].match(/^(\S+)/);
            listing.postcode = postcodeMatch ? postcodeMatch[1] : features[2];
        }
    }

    // Parse feature sections
    const featureSections = html.matchAll(/<section[^>]*class="[^"]*feature[^"]*"[^>]*>([\s\S]*?)<\/section>/gi);

    for (const section of featureSections) {
        const sectionHtml = section[1];
        const classMatch = section[0].match(/class="([^"]+)"/);
        const classes = classMatch ? classMatch[1] : '';

        // Price section
        if (classes.includes('feature--price_room_only')) {
            const keyMatch = sectionHtml.match(/<dt[^>]*class="feature-list__key"[^>]*>([\s\S]*?)<\/dt>/i);
            const valueMatch = sectionHtml.match(/<dd[^>]*class="feature-list__value"[^>]*>([\s\S]*?)<\/dd>/i);

            if (keyMatch) {
                const rentText = keyMatch[1].replace(/<[^>]+>/g, '').trim();
                // Match both £ and &pound; HTML entity
                const rentMatch = rentText.match(/(?:£|&pound;)(\d+(?:,\d+)?)/);
                if (rentMatch) {
                    let rentVal = parseInt(rentMatch[1].replace(',', ''), 10);
                    // Convert weekly to monthly
                    if (rentText.toLowerCase().includes('pw')) {
                        rentVal = Math.round(rentVal * 4.33);
                    }
                    listing.rent = rentVal;
                }
            }

            if (valueMatch) {
                const roomText = valueMatch[1].replace(/<[^>]+>/g, '').trim().toLowerCase();
                if (roomText.includes('double')) {
                    listing.room_type = roomText.includes('en suite') || roomText.includes('ensuite')
                        ? 'Double room (en-suite)'
                        : 'Double room';
                } else if (roomText.includes('single')) {
                    listing.room_type = 'Single room';
                } else {
                    listing.room_type = valueMatch[1].replace(/<[^>]+>/g, '').trim();
                }
            }
            continue;
        }

        // Parse feature list key-value pairs
        const featureList = sectionHtml.match(/<dl[^>]*class="feature-list"[^>]*>([\s\S]*?)<\/dl>/i);
        if (featureList) {
            const keys = [...featureList[1].matchAll(/<dt[^>]*class="feature-list__key"[^>]*>([\s\S]*?)<\/dt>/gi)]
                .map(m => m[1].replace(/<[^>]+>/g, '').trim());
            const values = [...featureList[1].matchAll(/<dd[^>]*class="feature-list__value"[^>]*>([\s\S]*?)<\/dd>/gi)]
                .map(m => m[1].replace(/<[^>]+>/g, '').trim());

            for (let i = 0; i < keys.length && i < values.length; i++) {
                const keyName = keys[i].toLowerCase()
                    .replace(/\s+/g, '_')
                    .replace(/\?/g, '')
                    .replace(/#/g, 'num')
                    .replace(/\//g, '_');
                const value = values[i];

                switch (keyName) {
                    case 'available':
                        listing.available = value;
                        break;
                    case 'minimum_term':
                        listing.minimum_term = value;
                        break;
                    case 'furnishings':
                        listing.furnishings = value;
                        break;
                    case 'bills_included':
                    case 'bills_inc':
                        listing.bills_included = value;
                        break;
                    case 'deposit':
                    case 'deposit_(room_1)': {
                        const depositMatch = value.match(/£?(\d+(?:,\d+)?)/);
                        if (depositMatch) {
                            listing.deposit = parseInt(depositMatch[1].replace(',', ''), 10);
                        }
                        break;
                    }
                    case 'couples_ok':
                        listing.couples_ok = value;
                        break;
                    case 'pets_ok':
                        listing.pets_ok = value;
                        break;
                    case 'parking':
                        listing.parking = value;
                        break;
                    case 'looking_for':
                    case 'gender':
                        listing.gender = value;
                        break;
                    case 'occupation':
                    case 'occupation_preferred':
                        listing.occupation = value;
                        break;
                    case 'living_room':
                        listing.living_room = value;
                        break;
                    case 'num_flatmates':
                    case 'current_flatmates': {
                        const numMatch = value.match(/(\d+)/);
                        if (numMatch) {
                            listing.num_flatmates = parseInt(numMatch[1], 10);
                        }
                        break;
                    }
                }
            }
        }
    }

    // Images
    const imageMatches = html.matchAll(/<a[^>]*class="photo-gallery__thumbnail-link"[^>]*href="([^"]+)"/gi);
    listing.images = [...imageMatches].map(m => m[1]).filter(Boolean);

    return listing;
}

/**
 * Fetch and parse a single listing
 */
export async function fetchListing(flatshareId: string): Promise<ScrapedListing | null> {
    const url = buildListingUrl(flatshareId);

    try {
        const response = await fetch(url, { headers: HEADERS });

        if (!response.ok) {
            if (response.status === 404) {
                return null; // Listing no longer exists
            }
            throw new Error(`HTTP ${response.status}`);
        }

        const html = await response.text();
        return parseListing(html, flatshareId);
    } catch (e) {
        console.error(`Error fetching ${flatshareId}:`, e);
        return null;
    }
}

/**
 * Check if a listing URL is still live (returns updated listing data if available)
 * This is the shared function used by both scraper and freshness checker
 */
export async function checkListingFreshness(flatshareId: string): Promise<FreshnessResult> {
    const listing = await fetchListing(flatshareId);

    return {
        id: flatshareId,
        is_live: listing !== null && listing.rent !== undefined,
        updated_listing: listing ?? undefined,
    };
}

/**
 * Check freshness for multiple listings in parallel with rate limiting
 */
export async function checkListingsFreshness(
    ids: string[],
    concurrency = 5,
    onResult?: (result: FreshnessResult) => void
): Promise<FreshnessResult[]> {
    const results: FreshnessResult[] = [];

    // Process in batches for rate limiting
    for (let i = 0; i < ids.length; i += concurrency) {
        const batch = ids.slice(i, i + concurrency);
        const batchResults = await Promise.all(
            batch.map(id => checkListingFreshness(id))
        );

        for (const result of batchResults) {
            results.push(result);
            onResult?.(result);
        }

        // Rate limit between batches
        if (i + concurrency < ids.length) {
            await new Promise(r => setTimeout(r, 500));
        }
    }

    return results;
}

/**
 * Build searchable summary for embedding
 */
export function buildSummary(listing: ScrapedListing): string {
    const parts = [
        listing.room_type || 'Room',
        `in ${listing.location || 'London'}`,
        listing.rent ? `- £${listing.rent}/month.` : '',
        (listing.detail || '').slice(0, 300),
    ];
    return parts.filter(Boolean).join(' ');
}
