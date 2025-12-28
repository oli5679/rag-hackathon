import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUserListings } from './useUserListings';
import { streamBrowseMatches, type RecentFeedback } from '../api/browse';
import type { ListingWithScore, IdealListing } from '../types';

const BATCH_SIZE = 10;
const MIN_REMAINING = 3; // Refetch when this many unseen listings remain

interface UseBrowseReturn {
    listings: ListingWithScore[];
    loading: boolean;
    hasMore: boolean;
    currentIndex: number;
    idealListing: IdealListing | null;
    loadMore: () => void;
    handleLike: (listing: ListingWithScore) => Promise<void>;
    handleDislike: (listing: ListingWithScore, reason?: string) => Promise<void>;
    refresh: () => void;
}

export function useBrowse(conversation: Array<{ role: string; content: string }>): UseBrowseReturn {
    const { session } = useAuth();
    const { listings: userListings, saveFeedback, getSeenPropertyIds, loading: userListingsLoading } = useUserListings();

    const [listings, setListings] = useState<ListingWithScore[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [idealListing, setIdealListing] = useState<IdealListing | null>(null);

    const isLoadingRef = useRef(false);

    // Derive recent feedback from userListings for reranking context
    const recentFeedback: RecentFeedback[] = userListings.slice(0, 20).map(f => ({
        property_id: f.property_id,
        feedback_type: f.feedback_type as 'like' | 'dislike',
        dislike_reason: f.dislike_reason || undefined,
    }));

    const loadMore = useCallback(async () => {
        if (!session?.access_token || isLoadingRef.current || !hasMore || userListingsLoading) {
            return;
        }

        isLoadingRef.current = true;
        setLoading(true);

        try {
            // Combine seen property IDs with already loaded listing IDs
            const seenIds = getSeenPropertyIds();
            const excludeIds = [...seenIds, ...listings.map(l => l.id)];
            const newListings: ListingWithScore[] = [];

            await streamBrowseMatches(
                conversation,
                excludeIds,
                recentFeedback,
                (event) => {
                    if (event.type === 'init') {
                        if (event.idealListing) {
                            setIdealListing(event.idealListing);
                        }
                    } else if (event.type === 'score' && event.match) {
                        const listing: ListingWithScore = {
                            ...event.match.listing,
                            score: event.match.score / 100,
                            reasoning: event.match.reasoning?.overall_reasoning,
                        };
                        newListings.push(listing);
                    } else if (event.type === 'done') {
                        newListings.sort((a, b) => (b.score || 0) - (a.score || 0));
                        setListings(prev => [...prev, ...newListings]);

                        if (newListings.length < BATCH_SIZE) {
                            setHasMore(false);
                        }
                    }
                },
                BATCH_SIZE
            );
        } catch (error) {
            console.error('[useBrowse] Error loading matches:', error);
            setHasMore(false);
        } finally {
            setLoading(false);
            isLoadingRef.current = false;
        }
    }, [conversation, listings, session, hasMore, userListingsLoading, getSeenPropertyIds, recentFeedback]);

    // Auto-load when running low on listings
    useEffect(() => {
        const remaining = listings.length - currentIndex;
        if (remaining <= MIN_REMAINING && hasMore && !loading && !isLoadingRef.current && !userListingsLoading) {
            loadMore();
        }
    }, [currentIndex, listings.length, hasMore, loading, loadMore, userListingsLoading]);

    const handleLike = useCallback(async (listing: ListingWithScore) => {
        await saveFeedback(listing.id, 'like', listing);
        setCurrentIndex(prev => prev + 1);
    }, [saveFeedback]);

    const handleDislike = useCallback(async (listing: ListingWithScore, reason?: string) => {
        await saveFeedback(listing.id, 'dislike', null, reason);
        setCurrentIndex(prev => prev + 1);
    }, [saveFeedback]);

    const refresh = useCallback(() => {
        setListings([]);
        setCurrentIndex(0);
        setHasMore(true);
    }, []);

    return {
        listings,
        loading,
        hasMore,
        currentIndex,
        idealListing,
        loadMore,
        handleLike,
        handleDislike,
        refresh,
    };
}
