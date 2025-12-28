/**
 * Filtering utilities for listings
 * Matches listings against ideal listing criteria
 */

import type { Listing, IdealListing } from './types.ts';

/**
 * Check if value represents 'yes'
 */
function matchesYes(value: unknown): boolean {
    if (!value) return false;
    return ['yes', 'y', 'true', '1'].includes(String(value).toLowerCase().trim());
}

/**
 * Check if listing value contains ideal value (case-insensitive)
 */
function matchesValue(listingVal: unknown, idealVal: string): boolean {
    if (!listingVal || !idealVal) return true;
    return String(listingVal).toLowerCase().includes(idealVal.toLowerCase());
}

/**
 * Filter listings based on ideal listing criteria
 */
export function filterByIdeal(listings: Listing[], ideal: IdealListing): Listing[] {
    let filtered = listings;

    // Rent filters
    if (ideal.max_rent) {
        filtered = filtered.filter((l) => l.price > 0 && l.price <= ideal.max_rent!);
    }

    if (ideal.min_rent) {
        filtered = filtered.filter((l) => l.price >= ideal.min_rent!);
    }

    // Boolean filters: strict "Yes" requirement
    const booleanFields: Array<keyof Listing & keyof IdealListing> = [
        'pets_ok',
        'couples_ok',
        'bills_included',
        'parking',
    ];

    for (const field of booleanFields) {
        if (ideal[field] === 'Yes') {
            filtered = filtered.filter((l) => matchesYes(l[field]));
        }
    }

    // String match filters
    const stringFields: Array<keyof Listing & keyof IdealListing> = [
        'property_type',
        'furnishings',
    ];

    for (const field of stringFields) {
        const idealValue = ideal[field];
        if (idealValue && typeof idealValue === 'string') {
            filtered = filtered.filter((l) => matchesValue(l[field], idealValue));
        }
    }

    return filtered;
}

/**
 * Exclude listings by ID
 */
export function excludeByIds(listings: Listing[], excludeIds: string[]): Listing[] {
    if (!excludeIds.length) return listings;
    const excludeSet = new Set(excludeIds);
    return listings.filter((l) => !excludeSet.has(l.id));
}
