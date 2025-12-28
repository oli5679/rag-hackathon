import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUserListings } from './useUserListings';
import { useJourneyState } from './useJourneyState';
import { chatApi } from '../api/functions';
import { normalizeRent } from '../utils/rent';
import { supabase } from '../lib/supabase';
import type {
  ChatMessage,
  ListingWithScore,
  IdealListing,
  StreamEvent,
} from '../types';

const WELCOME_MESSAGE = `Hi! I'm your London flat-finding assistant.

I'll help you find the perfect place by asking a few questions about what you're looking for. Once I understand your needs, I'll search current listings and can set up daily email alerts for new matches.

Tell me a bit about what you're looking for!`;

export function useChatController() {
  const { session, user } = useAuth();
  const { likedListings, saveFeedback, isLiked, getSeenPropertyIds } = useUserListings();
  const { state: journeyState, updateState: updateJourneyState } = useJourneyState();
  const hasChatted = useRef(false);
  const hasLoadedMessages = useRef(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: WELCOME_MESSAGE }
  ]);
  const [listings, setListings] = useState<ListingWithScore[]>([]);
  const [idealListing, setIdealListing] = useState<IdealListing | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [listingsLoading, setListingsLoading] = useState(false);
  const [searchSuggested, setSearchSuggested] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(true);

  // Load messages from Supabase on mount
  useEffect(() => {
    if (!user || hasLoadedMessages.current) {
      setMessagesLoading(false);
      return;
    }

    const loadMessages = async () => {
      const { data } = await supabase
        .from('chat_messages')
        .select('role, content, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (data && data.length > 0) {
        const loadedMessages: ChatMessage[] = data.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));
        setMessages(loadedMessages);
        hasChatted.current = true;
      }
      hasLoadedMessages.current = true;
      setMessagesLoading(false);
    };

    loadMessages();
  }, [user]);

  // Save message to Supabase
  const persistMessage = useCallback(async (msg: ChatMessage) => {
    if (!user) return;
    await supabase.from('chat_messages').insert({
      user_id: user.id,
      role: msg.role,
      content: msg.content,
    });
  }, [user]);

  const handleStreamEvent = useCallback((event: StreamEvent) => {
    switch (event.type) {
      case 'init':
        setListings([]);
        setIdealListing(event.idealListing);
        break;

      case 'score': {
        const { listing, score, reasoning } = event.match;
        const normalizedScore = Math.min(score / 100, 1);
        const newListing: ListingWithScore = {
          ...normalizeRent(listing),
          score: normalizedScore,
          reasoning: reasoning?.overall_reasoning,
        };

        setListings((prev) => {
          const updated = [...prev, newListing];
          return updated.sort((a, b) => (b.score || 0) - (a.score || 0));
        });
        break;
      }

      case 'done':
        setListingsLoading(false);
        break;
    }
  }, []);

  const searchListings = useCallback(async () => {
    if (!session?.access_token) return;

    setListingsLoading(true);
    setListings([]);

    try {
      const seenIds = getSeenPropertyIds();
      await chatApi.findMatchesStream(
        messages,
        handleStreamEvent,
        seenIds
      );
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setListingsLoading(false);
      setSearchSuggested(false);
    }
  }, [session, messages, handleStreamEvent, getSeenPropertyIds]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!session?.access_token) return;

      const userMsg: ChatMessage = { role: 'user', content: text };
      setMessages((prev) => [...prev, userMsg]);
      persistMessage(userMsg);

      setChatLoading(true);

      try {
        const history = messages;
        const response = await chatApi.sendMessage(text, history);

        const assistantMsg: ChatMessage = { role: 'assistant', content: response.assistantMessage };
        setMessages((prev) => [...prev, assistantMsg]);
        persistMessage(assistantMsg);

        if (response.searchSuggested) {
          setSearchSuggested(true);
        }

        // Mark has_chatted on first message
        if (!hasChatted.current && !journeyState?.has_chatted) {
          hasChatted.current = true;
          updateJourneyState({ has_chatted: true }).catch(() => {});
        }
      } catch (err) {
        console.error('Chat error:', err);
        const errorMsg: ChatMessage = { role: 'assistant', content: 'Sorry, something went wrong.' };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setChatLoading(false);
      }
    },
    [session, messages, journeyState, updateJourneyState, persistMessage]
  );

  const handleReject = useCallback(
    async (listingId: string) => {
      await saveFeedback(listingId, 'dislike');
    },
    [saveFeedback]
  );

  const handleShortlist = useCallback(
    async (listing: ListingWithScore) => {
      if (!isLiked(listing.id)) {
        await saveFeedback(listing.id, 'like', listing);
      }
    },
    [isLiked, saveFeedback]
  );

  const handleClearChat = useCallback(async () => {
    if (!user) return;
    await supabase.from('chat_messages').delete().eq('user_id', user.id);
    setMessages([{ role: 'assistant', content: WELCOME_MESSAGE }]);
    setListings([]);
    setIdealListing(null);
    setSearchSuggested(false);
    hasChatted.current = false;
    hasLoadedMessages.current = false;
  }, [user]);

  const handleNewConversation = useCallback(() => {
    setMessages([{ role: 'assistant', content: WELCOME_MESSAGE }]);
    setListings([]);
    setIdealListing(null);
    setSearchSuggested(false);
  }, []);

  return {
    messages,
    listings,
    idealListing,
    chatLoading,
    listingsLoading,
    searchSuggested,
    messagesLoading,
    shortlist: likedListings,
    sendMessage,
    searchListings,
    handleReject,
    handleShortlist,
    handleNewConversation,
    handleClearChat,
  };
}
