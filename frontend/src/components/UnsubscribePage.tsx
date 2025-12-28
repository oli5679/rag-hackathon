import { useState, useEffect } from 'react';
import { Box, Typography, Button, CircularProgress, Alert } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { supabase } from '../lib/supabase';

interface UnsubscribePageProps {
    alertId: string;
    token: string;
}

export default function UnsubscribePage({ alertId, token }: UnsubscribePageProps) {
    const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'invalid'>('loading');
    const [message, setMessage] = useState('');

    useEffect(() => {
        handleUnsubscribe();
    }, [alertId, token]);

    const handleUnsubscribe = async () => {
        try {
            // Get alert to verify token
            const { data: alert, error: fetchError } = await supabase
                .from('email_alerts')
                .select('id, enabled, profiles!inner(email)')
                .eq('id', alertId)
                .single();

            if (fetchError || !alert) {
                setStatus('invalid');
                setMessage('This unsubscribe link is invalid or has expired.');
                return;
            }

            // Verify token (simple hash check)
            const expectedToken = await hashToken(`${alertId}:${alert.profiles.email}`);
            if (token !== expectedToken) {
                setStatus('invalid');
                setMessage('This unsubscribe link is invalid.');
                return;
            }

            // Already unsubscribed?
            if (!alert.enabled) {
                setStatus('success');
                setMessage('You have already unsubscribed from these alerts.');
                return;
            }

            // Disable the alert
            const { error: updateError } = await supabase
                .from('email_alerts')
                .update({ enabled: false })
                .eq('id', alertId);

            if (updateError) {
                console.error('Update error:', updateError);
                setStatus('error');
                setMessage('Failed to unsubscribe. Please try again.');
                return;
            }

            setStatus('success');
            setMessage('You have been successfully unsubscribed from email alerts.');

        } catch (err) {
            console.error('Unsubscribe error:', err);
            setStatus('error');
            setMessage('An unexpected error occurred. Please try again.');
        }
    };

    const goHome = () => {
        window.location.href = '/';
    };

    return (
        <Box sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: '#f5f5f5',
            p: 3,
        }}>
            <Box sx={{
                bgcolor: 'white',
                borderRadius: 3,
                p: 6,
                textAlign: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                maxWidth: 400,
                width: '100%',
            }}>
                {status === 'loading' && (
                    <>
                        <CircularProgress sx={{ color: '#10a37f', mb: 2 }} />
                        <Typography variant="h6" color="text.secondary">
                            Processing...
                        </Typography>
                    </>
                )}

                {status === 'success' && (
                    <>
                        <CheckCircleIcon sx={{ fontSize: 64, color: '#10a37f', mb: 2 }} />
                        <Typography variant="h5" sx={{ fontWeight: 600, mb: 2 }}>
                            Unsubscribed
                        </Typography>
                        <Typography color="text.secondary" sx={{ mb: 3 }}>
                            {message}
                        </Typography>
                        <Button
                            variant="contained"
                            onClick={goHome}
                            sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                        >
                            Back to Flat Finder
                        </Button>
                    </>
                )}

                {(status === 'error' || status === 'invalid') && (
                    <>
                        <ErrorIcon sx={{ fontSize: 64, color: '#dc2626', mb: 2 }} />
                        <Typography variant="h5" sx={{ fontWeight: 600, mb: 2, color: '#dc2626' }}>
                            {status === 'invalid' ? 'Invalid Link' : 'Error'}
                        </Typography>
                        <Alert severity="error" sx={{ mb: 3, textAlign: 'left' }}>
                            {message}
                        </Alert>
                        <Button
                            variant="contained"
                            onClick={goHome}
                            sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                        >
                            Back to Flat Finder
                        </Button>
                    </>
                )}
            </Box>
        </Box>
    );
}

// Same hash function as backend
// TODO: Move token validation to an edge function for proper security
async function hashToken(input: string): Promise<string> {
    const encoder = new TextEncoder();
    const secret = import.meta.env.VITE_JWT_SECRET || 'super-secret-jwt-token-with-at-least-32-characters-long';
    const data = encoder.encode(input + secret);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
