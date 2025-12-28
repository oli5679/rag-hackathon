/**
 * OpenAI client for Supabase Edge Functions
 * Handles embeddings, chat completions, and scoring
 */

import type { Message, Rule, IdealListing, ScoreResult } from './types.ts';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';
const VISION_MODEL = 'gpt-4o';

/**
 * Get OpenAI API key from environment
 */
function getApiKey(): string {
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) throw new Error('OPENAI_API_KEY not set');
    return key;
}

/**
 * Make OpenAI API request
 */
async function openaiRequest(endpoint: string, body: Record<string, unknown>): Promise<unknown> {
    const response = await fetch(`https://api.openai.com/v1/${endpoint}`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${getApiKey()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    return response.json();
}

/**
 * Generate embedding for text
 */
export async function embed(text: string): Promise<number[]> {
    const response = await openaiRequest('embeddings', {
        model: EMBEDDING_MODEL,
        input: text,
    }) as { data: Array<{ embedding: number[] }> };

    return response.data[0].embedding;
}

/**
 * Generate chat completion
 */
export async function chat(messages: Message[], maxTokens = 200): Promise<string> {
    const response = await openaiRequest('chat/completions', {
        model: CHAT_MODEL,
        messages,
        max_tokens: maxTokens,
    }) as { choices: Array<{ message: { content: string } }> };

    return response.choices[0].message.content || '';
}

/**
 * Summarize conversation for vector search
 */
export async function summarizeConversation(conversation: Message[]): Promise<string> {
    const convText = conversation.map((m) => `${m.role}: ${m.content}`).join('\n');

    const response = await openaiRequest('chat/completions', {
        model: CHAT_MODEL,
        messages: [
            {
                role: 'system',
                content: `Extract the information from the conversation in a structured format.
Focus on: what the user is looking for, their key requirements, preferences, and any deal-breakers.
Be concise and factual.`,
            },
            { role: 'user', content: convText },
        ],
        max_tokens: 500,
    }) as { choices: Array<{ message: { content: string } }> };

    return response.choices[0].message.content || '';
}

/**
 * Generate ideal listing criteria from conversation
 */
export async function generateIdealListing(conversation: Message[]): Promise<IdealListing> {
    const convText = conversation.map((m) => `${m.role}: ${m.content}`).join('\n');

    const response = await openaiRequest('chat/completions', {
        model: CHAT_MODEL,
        messages: [
            {
                role: 'system',
                content: `Based on the conversation, create an ideal room listing that matches what the user is looking for.
Return JSON with this schema (use null for unspecified fields):
{
    "available": "string date or 'Now' or null",
    "bills_included": "Yes" or "No" or null,
    "couples_ok": "Yes" or "No" or null,
    "deposit": number or null,
    "detail": "string - detailed description of ideal room/property",
    "furnishings": "Furnished" or "Unfurnished" or null,
    "gender": "Males only" or "Females only" or null,
    "living_room": "shared" or "private" or null,
    "location": "string - preferred area/location",
    "minimum_term": "string e.g. '6 months', '12 months' or null",
    "occupation": "Professional" or "Student" or null,
    "parking": "Yes" or "No" or null,
    "pets_ok": "Yes" or "No" or null,
    "postcode": "string postcode area or null",
    "property_type": "House share" or "Flat share" or "Studio" or null,
    "max_rent": number - maximum monthly rent or null,
    "min_rent": number - minimum monthly rent or null,
    "target_location": "string - place user needs to commute to (e.g. 'Bank Station', 'Canary Wharf') or null",
    "max_commute": "string - acceptable commute time (e.g. '30 minutes', '45 min by tube') or null",
    "min_tenancy_months": number - minimum months user can commit to (e.g. 3, 6, 12) or null
}
Extract preferences from the conversation. Only set fields that are mentioned or clearly implied.`,
            },
            { role: 'user', content: convText },
        ],
        response_format: { type: 'json_object' },
    }) as { choices: Array<{ message: { content: string } }> };

    return JSON.parse(response.choices[0].message.content || '{}');
}

/**
 * Extract rules from user message
 */
export async function extractRules(message: string, existingRules: Rule[]): Promise<Rule[]> {
    const rulesJson = JSON.stringify(existingRules);

    const response = await openaiRequest('chat/completions', {
        model: CHAT_MODEL,
        messages: [
            {
                role: 'system',
                content: `You extract search filters from user messages about room hunting in London.

RULES:
- Only extract preferences, not vague mentions or questions
- Be reasonably strict: "under £700" or "max £700" → extract budget.
- "I need pets allowed" or "I have a dog" → extract pets_allowed. "do you allow pets?" → don't extract
- If user states a preference confidently, extract it. If they're asking or unsure, don't.

Return a JSON array of rules. Each rule has: field, value, and optionally unit.
Supported fields:
- max_budget (integer, unit: "GBP")
- target_location (string - place user commutes TO)
- max_commute (string - acceptable travel time)
- min_tenancy (integer - minimum months)
- pets_allowed (boolean)
- bills_included (boolean)
- couples_ok (boolean)
- parking (boolean)
- furnished (boolean)

Return the COMPLETE updated list (keep existing rules unless user contradicts them).`,
            },
            { role: 'user', content: `Current rules: ${rulesJson}\n\nNew message: ${message}` },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 300,
    }) as { choices: Array<{ message: { content: string } }> };

    try {
        const result = JSON.parse(response.choices[0].message.content || '{}');
        if (Array.isArray(result)) return result;
        if (result.rules && Array.isArray(result.rules)) return result.rules;
        return existingRules;
    } catch {
        return existingRules;
    }
}

/**
 * Score a listing against user preferences
 */
export async function scoreListing(
    conversationSummary: string,
    idealListing: IdealListing,
    listingSummary: string,
    imageUrls?: string[]
): Promise<ScoreResult> {
    const targetLocation = idealListing.target_location;
    const maxCommute = idealListing.max_commute;

    let commuteSection = '';
    if (targetLocation) {
        commuteSection = `
IMPORTANT - COMMUTE REQUIREMENTS:
The user needs to commute to: ${targetLocation}
Ideal max commute: ${maxCommute || 'not specified, assume ~40 minutes'}

When scoring location_match, HEAVILY weight the commute.
`;
    }

    const system = `You are evaluating a room listing for a user searching for accommodation in London.
${commuteSection}
IMPORTANT - IMAGE ANALYSIS:
Look carefully at the listing photos and evaluate room quality, furniture, cleanliness, and overall appeal.

Return JSON with this schema:
{
    "location_match": {"reasoning": "string", "score": number (1-100)},
    "price_match": {"reasoning": "string", "score": number (1-100)},
    "tenancy_match": {"reasoning": "string", "score": number (1-100)},
    "amenities_match": {"reasoning": "string", "score": number (1-100)},
    "visual_quality": {"reasoning": "string", "score": number (1-100)},
    "overall_reasoning": "string - 2-3 sentence summary",
    "overall_score": number (1-100)
}

Be critical and realistic. 50 is average, 70+ is good, 90+ is excellent.`;

    const idealText = Object.entries(idealListing)
        .filter(([, v]) => v != null)
        .map(([k, v]) => `- ${k}: ${v}`)
        .join('\n');

    const userContent: Array<{ type: string; text?: string; image_url?: { url: string; detail: string } }> = [
        {
            type: 'text',
            text: `CONVERSATION SUMMARY:\n${conversationSummary}\n\nIDEAL LISTING CRITERIA:\n${idealText}\n\nLISTING TO EVALUATE:\n${listingSummary}`,
        },
    ];

    if (imageUrls && imageUrls.length > 0) {
        userContent.push({ type: 'text', text: '\nLISTING IMAGES:' });
        for (const url of imageUrls.slice(0, 5)) {
            userContent.push({
                type: 'image_url',
                image_url: { url, detail: 'low' },
            });
        }
    }

    const response = await openaiRequest('chat/completions', {
        model: imageUrls?.length ? VISION_MODEL : CHAT_MODEL,
        messages: [
            { role: 'system', content: system },
            { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 500,
    }) as { choices: Array<{ message: { content: string } }> };

    return JSON.parse(response.choices[0].message.content || '{}');
}

/**
 * Determine conversation stage for chat flow
 */
export function determineStage(rules: Rule[], hasSearched = false): string {
    if (hasSearched) return 'post_search';

    const hasBudget = rules.some((r) => r.field === 'max_budget');
    const hasLocation = rules.some((r) =>
        ['target_location', 'max_commute', 'location', 'postcode', 'areas', 'area'].includes(r.field)
    );

    if (hasBudget && hasLocation) return 'ready_to_summarize';
    return 'discovery';
}

/**
 * Generate chat response based on conversation and rules
 */
export async function generateResponse(
    message: string,
    conversationHistory: Message[],
    rules: Rule[],
    hasSearched = false
): Promise<{ response: string; searchSuggested: boolean }> {
    const stage = determineStage(rules, hasSearched);
    const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const rulesText = rules.length > 0
        ? rules.map((r) => `- ${r.field.replace(/_/g, ' ')}: ${r.value}`).join('\n')
        : 'Nothing extracted yet - the user hasn\'t shared specifics';

    const systemPrompt = `You are a friendly flat-finding assistant helping users find rooms to rent in London.

Today's date: ${today}

## YOUR ROLE
Help users find their ideal flat through natural conversation. Build up a complete picture of their needs before suggesting they search.

## KNOWN PREFERENCES
${rulesText}

## CONVERSATION STAGE: ${stage}

## STAGE-SPECIFIC BEHAVIOR

### If stage is "discovery":
- Acknowledge what the user just said
- Ask ONE clarifying question about something we don't know yet
- Good topics: budget (if unknown), location/commute, move-in timing, room type, deal-breakers
- Keep it conversational - 1-2 sentences max
- DO NOT suggest searching yet

### If stage is "ready_to_summarize":
- Summarize what you've learned in a friendly way
- End with: "Does that sound right? If so, click 'Find Matches' to see what's available!"

### If stage is "post_search":
- The user has already searched
- Ask if they want to refine their search or set up daily alerts
- Be helpful and encouraging about the results

## RESPONSE STYLE
- Warm and conversational, like a helpful friend
- Keep responses SHORT - 2 sentences max
- Acknowledge what they said before asking something new`;

    const messages: Message[] = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory.slice(-20),
        { role: 'user', content: message },
    ];

    const responseText = await chat(messages);
    const searchSuggested = stage === 'ready_to_summarize';

    return { response: responseText, searchSuggested };
}
