import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { Box, TextField, IconButton, Typography, Button, Stepper, Step, StepLabel, Chip, Alert } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import SearchIcon from '@mui/icons-material/Search';
import NotificationsIcon from '@mui/icons-material/Notifications';
import EmailIcon from '@mui/icons-material/Email';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import type { ChatMessage } from '../types';

export type JourneyStep = 'chat' | 'feedback' | 'alerts' | 'complete';

interface ChatPanelProps {
    messages: ChatMessage[];
    onSend: (message: string) => void;
    onSearch: () => void;
    loading: boolean;
    searchSuggested: boolean;
    isLoggedIn?: boolean;
    onSignUpClick?: (message?: string) => void;
    hasResults?: boolean;
    onSetupAlerts?: () => void;
    journeyStep?: JourneyStep;
    feedbackCount?: number;
    onBackToBrowse?: () => void;
    onClearChat?: () => void;
}

const EXAMPLE_PROMPTS = [
    "Double room under £900/month in East London",
    "Studio flat near Victoria line, bills included",
    "Flatshare in Zone 2 with garden, max £1100",
    "Room in a house share near King's Cross",
];

const JOURNEY_STEPS = ['Describe your ideal flat', 'Find matches', 'Set up alerts'];

export default function ChatPanel({
    messages,
    onSend,
    onSearch,
    loading,
    searchSuggested,
    isLoggedIn,
    onSignUpClick,
    hasResults,
    onSetupAlerts,
    journeyStep = 'chat',
    feedbackCount = 0,
    onClearChat,
}: ChatPanelProps) {
    const [input, setInput] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSend = () => {
        if (!input.trim() || loading) return;

        if (!isLoggedIn) {
            onSignUpClick?.(input.trim());
            return;
        }

        onSend(input.trim());
        setInput('');
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleExampleClick = (prompt: string) => {
        if (!isLoggedIn) {
            setInput(prompt);
            onSignUpClick?.(prompt);
            return;
        }
        onSend(prompt);
    };

    const hasMessages = messages.length > 0;
    const userMessageCount = messages.filter(m => m.role === 'user').length;
    const canSearch = userMessageCount >= 1;

    // Calculate current journey step index for stepper
    const getActiveStep = () => {
        if (journeyStep === 'complete') return 3; // All complete
        if (journeyStep === 'alerts') return 2;
        if (journeyStep === 'feedback') return 1;
        return 0;
    };

    const isStepComplete = (stepIndex: number) => {
        const activeStep = getActiveStep();
        return stepIndex < activeStep;
    };

    return (
        <Box sx={{
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            maxWidth: 768,
            mx: 'auto',
            px: 2,
        }}>
            {/* Journey Progress - show for logged in users with messages */}
            {isLoggedIn && hasMessages && (
                <Box sx={{ pt: 2, pb: 1 }}>
                    <Stepper activeStep={getActiveStep()} alternativeLabel>
                        {JOURNEY_STEPS.map((label, index) => (
                            <Step key={label} completed={isStepComplete(index)}>
                                <StepLabel
                                    sx={{
                                        '& .MuiStepLabel-label': { fontSize: '0.75rem' },
                                        '& .MuiStepIcon-root.Mui-active': { color: '#10a37f' },
                                        '& .MuiStepIcon-root.Mui-completed': { color: '#10a37f' },
                                    }}
                                >
                                    {label}
                                </StepLabel>
                            </Step>
                        ))}
                    </Stepper>
                </Box>
            )}

            {/* Messages area */}
            <Box sx={{ flex: 1, overflow: 'auto', py: 3 }}>
                {!hasMessages ? (
                    // Empty state - clear value proposition
                    <Box sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        textAlign: 'center',
                    }}>
                        <Typography
                            variant="h4"
                            sx={{
                                fontWeight: 600,
                                mb: 2,
                                color: 'text.primary',
                            }}
                        >
                            Find your dream London flat with AI
                        </Typography>

                        {/* Clear value proposition */}
                        <Box sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            mb: 3,
                            p: 2,
                            bgcolor: '#f0fdf4',
                            borderRadius: 2,
                            border: '1px solid #bbf7d0',
                        }}>
                            <EmailIcon sx={{ color: '#10a37f' }} />
                            <Typography variant="body1" sx={{ color: '#166534' }}>
                                We scan the market daily and email you the best matches.
                            </Typography>
                        </Box>

                        {/* Example Prompts - Same for logged in/out */}
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'center', mb: 4, maxWidth: 600 }}>
                            {EXAMPLE_PROMPTS.map((prompt) => (
                                <Chip
                                    key={prompt}
                                    label={prompt}
                                    onClick={() => handleExampleClick(prompt)}
                                    icon={<SearchIcon sx={{ fontSize: '1rem !important' }} />}
                                    sx={{
                                        cursor: 'pointer',
                                        '&:hover': { bgcolor: '#e6f4f1' }
                                    }}
                                />
                            ))}
                        </Box>



                        {/* How it works */}
                        <Box sx={{
                            display: 'flex',
                            gap: 3,
                            mb: 4,
                            flexWrap: 'wrap',
                            justifyContent: 'center',
                        }}>
                            {[
                                { step: '1', text: 'Describe your ideal flat' },
                                { step: '2', text: 'We search London listings' },
                                { step: '3', text: 'Get daily email alerts' },
                            ].map(({ step, text }) => (
                                <Box key={step} sx={{
                                    textAlign: 'center',
                                    minWidth: 140,
                                }}>
                                    <Box sx={{
                                        width: 32,
                                        height: 32,
                                        borderRadius: '50%',
                                        bgcolor: '#10a37f',
                                        color: 'white',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        mx: 'auto',
                                        mb: 1,
                                        fontWeight: 600,
                                    }}>
                                        {step}
                                    </Box>
                                    <Typography variant="body2" color="text.secondary">
                                        {text}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>




                    </Box>
                ) : (
                    // Chat messages
                    <Box>
                        {isLoggedIn && onClearChat && (
                            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                                <Button
                                    size="small"
                                    startIcon={<DeleteOutlineIcon />}
                                    onClick={onClearChat}
                                    sx={{ color: 'text.secondary', fontSize: '0.75rem' }}
                                >
                                    Clear chat
                                </Button>
                            </Box>
                        )}
                        {messages.map((msg, idx) => (
                            <Box
                                key={idx}
                                sx={{
                                    py: 2,
                                    borderBottom: '1px solid',
                                    borderColor: 'divider',
                                    '&:last-child': { borderBottom: 'none' },
                                }}
                            >
                                <Typography
                                    variant="caption"
                                    sx={{
                                        color: 'text.secondary',
                                        display: 'block',
                                        mb: 0.5,
                                        fontWeight: 600,
                                    }}
                                >
                                    {msg.role === 'user' ? 'You' : 'Flat Finder'}
                                </Typography>
                                <Typography
                                    variant="body1"
                                    sx={{
                                        color: 'text.primary',
                                        whiteSpace: 'pre-wrap',
                                    }}
                                >
                                    {msg.content}
                                </Typography>
                            </Box>
                        ))}

                        {loading && (
                            <Box sx={{ py: 2 }}>
                                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5, fontWeight: 600 }}>
                                    Flat Finder
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 0.5 }}>
                                    {[0, 1, 2].map((i) => (
                                        <Box
                                            key={i}
                                            sx={{
                                                width: 6,
                                                height: 6,
                                                bgcolor: 'text.secondary',
                                                borderRadius: '50%',
                                                animation: 'pulse 1.4s ease-in-out infinite',
                                                animationDelay: `${i * 0.16}s`,
                                                '@keyframes pulse': {
                                                    '0%, 80%, 100%': { opacity: 0.3 },
                                                    '40%': { opacity: 1 }
                                                }
                                            }}
                                        />
                                    ))}
                                </Box>
                            </Box>
                        )}
                        <div ref={messagesEndRef} />
                    </Box>
                )}
            </Box>

            {/* Step-based CTAs */}
            {hasMessages && isLoggedIn && (
                <Box sx={{ pb: 2 }}>
                    {/* Step 1: Chat - encourage to describe preferences */}
                    {journeyStep === 'chat' && canSearch && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            <Typography variant="body2">
                                Tell us more about what you're looking for, then click "Find matches" to see properties.
                            </Typography>
                        </Alert>
                    )}

                    {/* Step 2: Feedback - encourage to rate properties */}
                    {journeyStep === 'feedback' && (
                        <Alert
                            severity="info"
                            sx={{ mb: 2 }}
                            action={
                                <Button
                                    variant="contained"
                                    size="small"
                                    startIcon={<SearchIcon />}
                                    onClick={onSearch}
                                    sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                                >
                                    Rate matches
                                </Button>
                            }
                        >
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                Step 2: Rate your matches ({feedbackCount}/10)
                            </Typography>
                            <Typography variant="body2">
                                Help us learn your preferences by rating 10 properties.
                            </Typography>
                        </Alert>
                    )}

                    {/* Step 3: Alerts - encourage to set up alerts */}
                    {journeyStep === 'alerts' && onSetupAlerts && (
                        <Alert
                            severity="success"
                            sx={{ mb: 2, bgcolor: '#f0fdf4', border: '1px solid #bbf7d0' }}
                            action={
                                <Button
                                    variant="contained"
                                    size="small"
                                    startIcon={<NotificationsIcon />}
                                    onClick={onSetupAlerts}
                                    sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                                >
                                    Set up alerts
                                </Button>
                            }
                        >
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                Step 3: Set up daily alerts
                            </Typography>
                            <Typography variant="body2">
                                You've rated {feedbackCount} properties! Get notified of new matches.
                            </Typography>
                        </Alert>
                    )}

                    {/* Action buttons for chat/feedback steps */}
                    {(journeyStep === 'chat' || journeyStep === 'feedback') && canSearch && (
                        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, flexWrap: 'wrap' }}>
                            <Button
                                variant="contained"
                                startIcon={<SearchIcon />}
                                onClick={onSearch}
                                disabled={loading}
                                sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                            >
                                {journeyStep === 'feedback' ? 'Continue rating' : 'Find matches'}
                            </Button>
                        </Box>
                    )}
                </Box>
            )}

            {/* Logged out user CTAs */}
            {hasMessages && !isLoggedIn && canSearch && (
                <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, pb: 2, flexWrap: 'wrap' }}>
                    <Button
                        variant="contained"
                        startIcon={<SearchIcon />}
                        onClick={() => onSignUpClick?.()}
                        sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}
                    >
                        Sign up to find matches
                    </Button>
                </Box>
            )}

            {/* Input area - visible to all users */}
            <Box sx={{
                pb: 3,
                pt: 1,
            }}>
                <Box sx={{
                    display: 'flex',
                    gap: 1,
                    p: 1,
                    bgcolor: 'background.paper',
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                }}>
                    <TextField
                        fullWidth
                        multiline
                        maxRows={4}
                        placeholder={hasMessages ? "Add more details about your search..." : "Describe your ideal flat (e.g., '2 bed in Hackney under £2000')..."}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={loading}
                        variant="standard"
                        InputProps={{
                            disableUnderline: true,
                        }}
                        sx={{
                            '& .MuiInputBase-root': {
                                p: 1,
                                fontSize: '0.95rem',
                            },
                        }}
                    />
                    <IconButton
                        onClick={handleSend}
                        disabled={loading || !input.trim()}
                        sx={{
                            alignSelf: 'flex-end',
                            bgcolor: input.trim() ? '#10a37f' : 'transparent',
                            color: input.trim() ? 'white' : 'text.secondary',
                            '&:hover': {
                                bgcolor: input.trim() ? '#0d8a6a' : 'rgba(0,0,0,0.04)',
                            },
                            '&.Mui-disabled': {
                                bgcolor: 'transparent',
                                color: 'text.disabled',
                            },
                        }}
                    >
                        <SendIcon fontSize="small" />
                    </IconButton>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 1 }}>
                    {isLoggedIn
                        ? "AI-powered search across current London rental listings"
                        : "Sign up free to start showing you the best matches"}
                </Typography>
            </Box>
        </Box>
    );
}
