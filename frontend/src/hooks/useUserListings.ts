import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Listing } from '../types';

export type FeedbackType = 'like' | 'dislike';

export interface UserListing {
    id: string;
    user_id: string;
    property_id: string;
    feedback_type: FeedbackType;
    listing_data: Record<string, unknown> | null;
    dislike_reason: string | null;
    search_session_id: string | null;
    created_at: string;
    updated_at: string;
}

interface UseUserListingsReturn {
    listings: UserListing[];
    likedListings: UserListing[];
    loading: boolean;
    saveFeedback: (
        propertyId: string,
        feedbackType: FeedbackType,
        listingData?: Listing | null,
        dislikeReason?: string
    ) => Promise<void>;
    removeListing: (propertyId: string) => Promise<void>;
    isLiked: (propertyId: string) => boolean;
    getSeenPropertyIds: () => string[];
    getLikedPropertyIds: () => string[];
}

export function useUserListings(): UseUserListingsReturn {
    const { user } = useAuth();
    const [listings, setListings] = useState<UserListing[]>([]);
    const [loading, setLoading] = useState(true);

    // Load user listings on mount
    useEffect(() => {
        if (!user) {
            setListings([]);
            setLoading(false);
            return;
        }

        const load = async () => {
            setLoading(true);
            const { data } = await supabase
                .from('user_listings')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            setListings((data as UserListing[]) || []);
            setLoading(false);
        };

        load();
    }, [user]);

    const likedListings = useMemo(
        () => listings.filter((l) => l.feedback_type === 'like'),
        [listings]
    );

    const likedIds = useMemo(
        () => new Set(likedListings.map((l) => l.property_id)),
        [likedListings]
    );

    const saveFeedback = useCallback(
        async (
            propertyId: string,
            feedbackType: FeedbackType,
            listingData: Listing | null = null,
            dislikeReason?: string
        ) => {
            if (!user) return;

            // Optimistic update
            const tempId = `temp-${Date.now()}`;
            const now = new Date().toISOString();
            const optimisticListing: UserListing = {
                id: tempId,
                user_id: user.id,
                property_id: propertyId,
                feedback_type: feedbackType,
                listing_data: listingData as unknown as Record<string, unknown>,
                dislike_reason: dislikeReason || null,
                search_session_id: null,
                created_at: now,
                updated_at: now,
            };

            setListings((prev) => {
                const filtered = prev.filter((l) => l.property_id !== propertyId);
                return [optimisticListing, ...filtered];
            });

            // Persist to database
            const { data, error } = await supabase
                .from('user_listings')
                .upsert(
                    {
                        user_id: user.id,
                        property_id: propertyId,
                        feedback_type: feedbackType,
                        listing_data: listingData as unknown as Record<string, unknown>,
                        dislike_reason: dislikeReason || null,
                        updated_at: now,
                    },
                    { onConflict: 'user_id,property_id' }
                )
                .select()
                .single();

            if (error) {
                // Rollback on error
                setListings((prev) => prev.filter((l) => l.id !== tempId));
                console.error('Failed to save feedback:', error);
                return;
            }

            // Replace temp with real data
            if (data) {
                setListings((prev) =>
                    prev.map((l) => (l.id === tempId ? (data as UserListing) : l))
                );
            }
        },
        [user]
    );

    const removeListing = useCallback(
        async (propertyId: string) => {
            if (!user) return;

            const removed = listings.find((l) => l.property_id === propertyId);
            setListings((prev) => prev.filter((l) => l.property_id !== propertyId));

            const { error } = await supabase
                .from('user_listings')
                .delete()
                .eq('user_id', user.id)
                .eq('property_id', propertyId);

            if (error && removed) {
                setListings((prev) => [removed, ...prev]);
                console.error('Failed to remove listing:', error);
            }
        },
        [user, listings]
    );

    const isLiked = useCallback(
        (propertyId: string) => likedIds.has(propertyId),
        [likedIds]
    );

    const getSeenPropertyIds = useCallback(
        () => listings.map((l) => l.property_id),
        [listings]
    );

    const getLikedPropertyIds = useCallback(
        () => likedListings.map((l) => l.property_id),
        [likedListings]
    );

    return {
        listings,
        likedListings,
        loading,
        saveFeedback,
        removeListing,
        isLiked,
        getSeenPropertyIds,
        getLikedPropertyIds,
    };
}
