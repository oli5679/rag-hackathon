/**
 * Send Email Alerts Edge Function
 *
 * Queue-based approach:
 * - Runs hourly via external cron trigger
 * - Processes alerts that haven't been sent in 24+ hours
 * - Orders by oldest last_sent_at (NULL = never sent, highest priority)
 * - Processes in batches to avoid timeouts
 * - Updates last_sent_at on success only
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { findMatches } from '../_shared/matching.ts';
import type { Profile, ScoredListing, IdealListing } from '../_shared/types.ts';

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const SITE_URL = Deno.env.get('SITE_URL') || 'http://localhost:5173';

// Config
const BATCH_SIZE = 10;  // Process this many per invocation
const MIN_HOURS_BETWEEN_SENDS = 24;  // Don't send more than once per day

interface AlertRow {
    id: string;
    user_id: string;
    enabled: boolean;
    search_criteria: Record<string, unknown> | null;
    last_sent_at: string | null;
    sent_count: number;
    profiles: Profile;
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL')!,
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        );

        const now = new Date();
        const cutoff = new Date(now.getTime() - MIN_HOURS_BETWEEN_SENDS * 60 * 60 * 1000);

        console.log(`[${now.toISOString()}] Processing email alerts queue`);
        console.log(`Cutoff: ${cutoff.toISOString()} (${MIN_HOURS_BETWEEN_SENDS}h ago)`);

        // Fetch alerts due for sending:
        // - enabled = true
        // - has search_criteria
        // - last_sent_at is NULL (never sent) OR older than cutoff
        // - order by oldest first (NULLs = highest priority)
        // - limit to batch size
        const { data: alerts, error } = await supabase
            .from('email_alerts')
            .select('*, profiles!inner(id, email)')
            .eq('enabled', true)
            .not('search_criteria', 'is', null)
            .or(`last_sent_at.is.null,last_sent_at.lt.${cutoff.toISOString()}`)
            .order('last_sent_at', { ascending: true, nullsFirst: true })
            .limit(BATCH_SIZE);

        if (error) throw error;

        if (!alerts?.length) {
            console.log('No alerts due for processing');
            return jsonResponse({ message: 'No alerts due', processed: 0 });
        }

        console.log(`Processing ${alerts.length} alerts (batch size: ${BATCH_SIZE})`);

        // Process each alert sequentially to avoid overwhelming external APIs
        const results: { email: string; status: string; error?: string }[] = [];

        for (const alert of alerts as AlertRow[]) {
            try {
                const result = await processAlert(supabase, alert);
                results.push(result);
                console.log(`✓ ${result.email}: ${result.status}`);
            } catch (err) {
                const errorMsg = err instanceof Error ? err.message : 'Unknown error';
                results.push({ email: alert.profiles.email, status: 'error', error: errorMsg });
                console.error(`✗ ${alert.profiles.email}: ${errorMsg}`);
            }
        }

        const successful = results.filter(r => r.status === 'sent').length;
        const noMatches = results.filter(r => r.status === 'no_matches').length;
        const failed = results.filter(r => r.status === 'error').length;

        console.log(`Done: ${successful} sent, ${noMatches} no matches, ${failed} failed`);

        return jsonResponse({
            message: 'Batch processed',
            processed: alerts.length,
            successful,
            noMatches,
            failed,
            results,
        });
    } catch (error) {
        console.error('Fatal error:', error);
        return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});

async function processAlert(
    supabase: ReturnType<typeof createClient>,
    alert: AlertRow
): Promise<{ email: string; status: string }> {
    const email = alert.profiles.email;
    const criteria = alert.search_criteria as IdealListing;

    // Find matching listings, excluding properties user has already seen
    const { matches } = await findMatches(supabase, criteria, {
        userId: alert.user_id,
        limit: 5,
    });

    if (!matches.length) {
        // No matches - still update last_sent_at so we don't keep retrying
        await supabase
            .from('email_alerts')
            .update({ last_sent_at: new Date().toISOString() })
            .eq('id', alert.id);
        return { email, status: 'no_matches' };
    }

    // Generate and send email
    const unsubscribeToken = await hashToken(`${alert.id}:${email}`);
    const unsubscribeUrl = `${SITE_URL}?unsubscribe=${alert.id}&token=${unsubscribeToken}`;

    const intro = await generateIntro(criteria, matches.length);
    const html = generateEmailHtml(intro, matches, unsubscribeUrl);

    if (RESEND_API_KEY) {
        await sendEmail(email, html);
    } else {
        console.log(`[DEV] Would send to ${email}: ${matches.length} matches`);
    }

    // Success - update last_sent_at and increment count
    await supabase
        .from('email_alerts')
        .update({
            last_sent_at: new Date().toISOString(),
            sent_count: (alert.sent_count || 0) + 1,
        })
        .eq('id', alert.id);

    return { email, status: 'sent' };
}

async function generateIntro(criteria: IdealListing, matchCount: number): Promise<string> {
    if (!OPENAI_API_KEY) {
        return `We found ${matchCount} new listings that match your criteria!`;
    }

    try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${OPENAI_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [{
                    role: 'user',
                    content: `Generate a friendly 2-sentence email intro for a flat-finding digest.
Criteria: ${JSON.stringify(criteria)}
Matches: ${matchCount}
Be brief and encouraging.`,
                }],
                max_tokens: 100,
            }),
        });

        const data = await response.json();
        return data.choices?.[0]?.message?.content || `Found ${matchCount} matches!`;
    } catch {
        return `We found ${matchCount} new listings that match your criteria!`;
    }
}

async function sendEmail(to: string, html: string): Promise<void> {
    const fromAddress = Deno.env.get('RESEND_FROM_EMAIL') || 'onboarding@resend.dev';

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: `Flat Finder <${fromAddress}>`,
            to,
            subject: `Your Daily Flat Matches - ${new Date().toLocaleDateString('en-GB')}`,
            html,
        }),
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Resend error ${response.status}: ${text}`);
    }
}

function generateEmailHtml(intro: string, matches: ScoredListing[], unsubscribeUrl: string): string {
    const listingsHtml = matches.map((item, i) => `
        <div style="margin-bottom:24px;padding:16px;border:1px solid #e0e0e0;border-radius:8px;background:#fff;">
            <h3 style="margin:0 0 8px;color:#1a1a1a;font-size:16px;">#${i + 1}: ${item.listing.title}</h3>
            <p style="margin:0 0 4px;color:#10a37f;font-weight:600;">£${item.listing.price}/month • ${item.listing.location}</p>
            <p style="margin:0 0 8px;color:#666;font-size:13px;">${item.listing.summary?.slice(0, 150) || ''}...</p>
            <span style="font-size:12px;color:#888;">Match: ${Math.round(item.score)}%</span>
            <a href="${item.listing.url}" style="display:inline-block;margin-left:16px;color:#10a37f;text-decoration:none;font-size:13px;">View →</a>
        </div>
    `).join('');

    return `
<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;color:#333;max-width:600px;margin:0 auto;padding:20px;background:#f5f5f5;">
    <div style="background:#fff;border-radius:12px;padding:24px;box-shadow:0 2px 8px rgba(0,0,0,0.1);">
        <h1 style="color:#10a37f;margin:0 0 16px;font-size:24px;text-align:center;">Flat Finder</h1>
        <div style="background:#f0fdf4;padding:16px;border-radius:8px;margin-bottom:24px;border-left:4px solid #10a37f;">
            <p style="margin:0;color:#166534;">${intro}</p>
        </div>
        <h2 style="color:#1a1a1a;font-size:18px;margin-bottom:16px;">Today's Top Matches</h2>
        ${listingsHtml}
        <div style="text-align:center;margin-top:32px;padding-top:24px;border-top:1px solid #e0e0e0;">
            <a href="${SITE_URL}" style="display:inline-block;background:#10a37f;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:500;">See More Matches</a>
        </div>
    </div>
    <div style="text-align:center;margin-top:24px;padding:16px;">
        <p style="color:#999;font-size:12px;margin:0;">
            You're receiving this because you signed up for Flat Finder alerts.<br>
            <a href="${unsubscribeUrl}" style="color:#999;text-decoration:underline;">Unsubscribe</a>
        </p>
    </div>
</body>
</html>`;
}

async function hashToken(input: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(input + (Deno.env.get('JWT_SECRET') || 'secret'));
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

function jsonResponse(data: unknown): Response {
    return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}
