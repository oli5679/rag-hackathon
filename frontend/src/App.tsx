import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import { CssBaseline, Box, Button, Typography, IconButton, Menu, MenuItem, Badge, Tabs, Tab } from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import NotificationsIcon from '@mui/icons-material/Notifications';
import FavoriteIcon from '@mui/icons-material/Favorite';

import ChatPanel from './components/ChatPanel';
import ResultsModal from './components/ResultsModal';
import LoginModal from './components/LoginModal';
import AlertsModal from './components/AlertsModal';
import BrowseMode from './components/BrowseMode';
import AlertsView from './components/AlertsView';
import LikedPropertiesList from './components/LikedPropertiesList';
import LikedPropertiesModal from './components/LikedPropertiesModal';
import UnsubscribePage from './components/UnsubscribePage';

import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useChatController } from './hooks/useChatController';
import { useJourneyState } from './hooks/useJourneyState';
import { useEmailAlerts } from './hooks/useEmailAlerts';
import { theme } from './theme';

// Check for unsubscribe params
function getUnsubscribeParams(): { alertId: string; token: string } | null {
    const params = new URLSearchParams(window.location.search);
    const alertId = params.get('unsubscribe');
    const token = params.get('token');
    if (alertId && token) {
        return { alertId, token };
    }
    return null;
}

function AppContent() {
    const { user, loading: authLoading, signOut } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [loginOpen, setLoginOpen] = useState(false);
    const [resultsOpen, setResultsOpen] = useState(false);
    const [alertsOpen, setAlertsOpen] = useState(false);
    const [likedOpen, setLikedOpen] = useState(false);
    const [hasViewedResults, setHasViewedResults] = useState(false);
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const [pendingMessage, setPendingMessage] = useState<string>('');
    const [showChat, setShowChat] = useState(false);

    // Derive currentView from URL
    const getCurrentViewFromPath = (): 'discover' | 'shortlist' | 'refine' | 'alerts' => {
        const path = location.pathname;
        if (path === '/shortlist') return 'shortlist';
        if (path === '/refine') return 'refine';
        if (path === '/alerts') return 'alerts';
        return 'discover';
    };

    const currentView = getCurrentViewFromPath();

    const { state: journeyState, getCurrentStep } = useJourneyState();

    // Redirect unauthenticated users or incomplete journeys away from protected routes
    useEffect(() => {
        const isProtectedRoute = ['/discover', '/shortlist', '/refine', '/alerts'].includes(location.pathname);
        const canAccessProtectedRoutes = user && journeyState && getCurrentStep() === 'complete';

        // Don't redirect if we're in the middle of an auth callback (magic link)
        const isAuthCallback = location.hash.includes('access_token') || location.hash.includes('error');

        if (isProtectedRoute && !canAccessProtectedRoutes && !isAuthCallback) {
            navigate('/', { replace: true });
        }
    }, [user, journeyState, location.pathname, location.hash, navigate, getCurrentStep]);

    const {
        messages,
        listings,
        chatLoading,
        listingsLoading,
        searchSuggested,
        idealListing,
        shortlist,
        sendMessage,
        searchListings,
        handleReject,
        handleShortlist,
        handleNewConversation,
        handleClearChat,
    } = useChatController();

    const { isEnabled, alert } = useEmailAlerts();

    const handleRemoveFromShortlist = (listingId: string) => {
        handleReject(listingId);
    };

    const handleViewLiked = () => {
        setLikedOpen(true);
        handleUserMenuClose();
    };

    // Check for pending messages in URL (Query Params) on login
    useEffect(() => {
        if (user && !authLoading) {
            const params = new URLSearchParams(window.location.search);
            const msg = params.get('pending_chat_message');

            if (msg) {
                sendMessage(msg);
                // Clean up URL
                const newUrl = window.location.pathname;
                window.history.replaceState({}, '', newUrl);
            }
        }
    }, [user, authLoading, sendMessage]);

    const handleSearch = async () => {
        setResultsOpen(true);
        await searchListings();
        setHasViewedResults(true);
    };

    const handleUserMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleUserMenuClose = () => {
        setAnchorEl(null);
    };

    const handleSignOut = () => {
        signOut();
        handleUserMenuClose();
        handleNewConversation();
        setHasViewedResults(false);
    };

    const handleSetupAlerts = () => {
        setAlertsOpen(true);
        handleUserMenuClose();
    };

    const handleNewChat = () => {
        handleNewConversation();
        setHasViewedResults(false);
    };

    return (
        <Box sx={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: '100vh',
            bgcolor: 'background.default',
        }}>
            {/* Header */}
            <Box sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 3,
                py: 1.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Typography
                        variant="h6"
                        sx={{
                            fontWeight: 600,
                            cursor: 'pointer',
                            color: 'text.primary',
                        }}
                        onClick={handleNewChat}
                    >
                        🏠 Flat Finder
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            color: 'text.secondary',
                            display: { xs: 'none', sm: 'block' },
                        }}
                    >
                        London rentals, made easy
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {user ? (
                        <>
                            <IconButton
                                size="small"
                                onClick={handleUserMenuOpen}
                                sx={{
                                    color: 'text.secondary',
                                    border: '1px solid',
                                    borderColor: 'divider',
                                }}
                            >
                                <PersonIcon />
                            </IconButton>
                            <Menu
                                anchorEl={anchorEl}
                                open={Boolean(anchorEl)}
                                onClose={handleUserMenuClose}
                                PaperProps={{
                                    sx: { minWidth: 180 }
                                }}
                            >
                                <MenuItem disabled sx={{ opacity: 0.7 }}>
                                    <Typography variant="body2" noWrap>
                                        {user.email}
                                    </Typography>
                                </MenuItem>
                                <MenuItem onClick={handleSetupAlerts}>
                                    <NotificationsIcon fontSize="small" sx={{ mr: 1 }} />
                                    Email alerts
                                </MenuItem>
                                <MenuItem onClick={handleSignOut}>
                                    Sign out
                                </MenuItem>
                            </Menu>
                        </>
                    ) : (
                        <>
                            <Button
                                size="small"
                                onClick={() => {
                                    setPendingMessage('');
                                    setLoginOpen(true);
                                }}
                                sx={{ color: 'text.secondary' }}
                            >
                                Sign in
                            </Button>
                            <Button
                                variant="contained"
                                size="small"
                                onClick={() => {
                                    setPendingMessage('');
                                    setLoginOpen(true);
                                }}
                                sx={{
                                    bgcolor: '#10a37f',
                                    color: 'white',
                                    '&:hover': { bgcolor: '#0d8a6a' },
                                }}
                            >
                                Sign up free
                            </Button>
                        </>
                    )}
                </Box>
            </Box>

            {/* Navigation Tabs - Only show when browsing is unlocked */}
            {user && journeyState && getCurrentStep() === 'complete' && !showChat && (
                <Box sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'white', px: 3 }}>
                    <Tabs
                        value={currentView}
                        onChange={(_, val) => navigate(`/${val}`)}
                        textColor="primary"
                        indicatorColor="primary"
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{
                            '& .MuiTab-root': {
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: '0.95rem',
                                minHeight: 48,
                                px: 3
                            }
                        }}
                    >
                        <Tab label="Discover" value="discover" />
                        <Tab
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    Shortlist
                                    {shortlist.length > 0 && (
                                        <Box sx={{
                                            bgcolor: '#ef4444',
                                            color: 'white',
                                            fontSize: '0.75rem',
                                            fontWeight: 700,
                                            px: 0.8,
                                            height: 20,
                                            minWidth: 20,
                                            borderRadius: 10,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            lineHeight: 1
                                        }}>
                                            {shortlist.length}
                                        </Box>
                                    )}
                                </Box>
                            }
                            value="shortlist"
                        />
                        <Tab label="Refine" value="refine" />
                        <Tab
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    Alerts
                                    <Box sx={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        bgcolor: isEnabled ? '#10a37f' : 'grey.400',
                                        boxShadow: isEnabled ? '0 0 0 2px rgba(16,163,127,0.2)' : 'none'
                                    }} />
                                </Box>
                            }
                            value="alerts"
                        />
                    </Tabs>
                </Box >
            )
            }

            {/* Main content */}
            {user && journeyState && getCurrentStep() === 'complete' && !showChat ? (
                <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    {currentView === 'discover' && (
                        <BrowseMode
                            conversation={messages.map(m => ({ role: m.role, content: m.content }))}
                            onSetupAlerts={() => navigate('/alerts')}
                            onChatMore={() => navigate('/refine')}
                        />
                    )}
                    {currentView === 'shortlist' && (
                        <LikedPropertiesList
                            listings={shortlist}
                            onRemove={handleRemoveFromShortlist}
                        />
                    )}
                    {currentView === 'refine' && (
                        <ChatPanel
                            messages={messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }))}
                            onSend={sendMessage}
                            onSearch={() => {
                                handleSearch();
                                navigate('/discover');
                            }}
                            loading={chatLoading}
                            searchSuggested={searchSuggested}
                            isLoggedIn={!!user}
                            onSignUpClick={(msg?: string) => {
                                setPendingMessage(msg || '');
                                setLoginOpen(true);
                            }}
                            hasResults={hasViewedResults}
                            onSetupAlerts={handleSetupAlerts}
                            journeyStep={user ? getCurrentStep() : 'chat'}
                            feedbackCount={journeyState?.feedback_count || 0}
                            onClearChat={handleClearChat}
                        />
                    )}
                    {currentView === 'alerts' && (
                        <AlertsView searchCriteria={idealListing as any} />
                    )}
                </Box>
            ) : (
                <Box sx={{ flex: 1, overflow: 'hidden' }}>
                    <ChatPanel
                        messages={messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }))}
                        onSend={sendMessage}
                        onSearch={handleSearch}
                        loading={chatLoading}
                        searchSuggested={searchSuggested}
                        isLoggedIn={!!user}
                        onSignUpClick={(msg?: string) => {
                            setPendingMessage(msg || '');
                            setLoginOpen(true);
                        }}
                        hasResults={hasViewedResults}
                        onSetupAlerts={handleSetupAlerts}
                        journeyStep={user ? getCurrentStep() : 'chat'}
                        feedbackCount={journeyState?.feedback_count || 0}
                        onClearChat={handleClearChat}
                    />
                </Box>
            )}

            {/* Results Modal */}
            {/* Results Modal */}
            <ResultsModal
                open={resultsOpen}
                onClose={() => setResultsOpen(false)}
                listings={listings}
                loading={listingsLoading}
                onSave={handleShortlist}
                onReject={handleReject}
                isLoggedIn={!!user}
                onLoginPrompt={() => {
                    setResultsOpen(false);
                    setLoginOpen(true);
                }}
                onSetupAlerts={handleSetupAlerts}
            />

            {/* Login Modal */}
            <LoginModal
                open={loginOpen}
                onClose={() => setLoginOpen(false)}
                pendingMessage={pendingMessage}
            />

            {/* Alerts Modal */}
            <AlertsModal
                open={alertsOpen}
                onClose={() => setAlertsOpen(false)}
                searchCriteria={idealListing as any}
            />
        </Box>
    );
}

export default function App() {
    // Check for unsubscribe page
    const unsubscribeParams = getUnsubscribeParams();

    if (unsubscribeParams) {
        return (
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <UnsubscribePage alertId={unsubscribeParams.alertId} token={unsubscribeParams.token} />
            </ThemeProvider>
        );
    }

    return (
        <BrowserRouter>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <AuthProvider>
                    <Routes>
                        <Route path="/" element={<AppContent />} />
                        <Route path="/discover" element={<AppContent />} />
                        <Route path="/shortlist" element={<AppContent />} />
                        <Route path="/refine" element={<AppContent />} />
                        <Route path="/alerts" element={<AppContent />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </AuthProvider>
            </ThemeProvider>
        </BrowserRouter>
    );
}
