import { useEffect, useRef, useState } from 'react';
import {
    Box,
    Card,
    CardContent,
    Typography,
    IconButton,
    Button,
    CircularProgress,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    RadioGroup,
    FormControlLabel,
    Radio,
    TextField,
    Alert,
    Chip,
    Stack,
    LinearProgress,
    Badge,
} from '@mui/material';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import NotificationsIcon from '@mui/icons-material/Notifications';
import RefreshIcon from '@mui/icons-material/Refresh';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ChatIcon from '@mui/icons-material/Chat';
import FavoriteIcon from '@mui/icons-material/Favorite';

import { useBrowse } from '../hooks/useBrowse';
import { useUserListings } from '../hooks/useUserListings';
import type { ListingWithScore } from '../types';

interface BrowseModeProps {
    conversation: Array<{ role: string; content: string }>;
    onSetupAlerts?: () => void;
    onChatMore?: () => void;
}

export default function BrowseMode({ conversation, onSetupAlerts, onChatMore }: BrowseModeProps) {
    const { listings, loading, hasMore, currentIndex, loadMore, handleLike, handleDislike, refresh } = useBrowse(conversation);
    const { likedListings } = useUserListings();

    const [feedbackCount, setFeedbackCount] = useState(0);
    const [dislikeDialogOpen, setDislikeDialogOpen] = useState(false);
    const [pendingDislike, setPendingDislike] = useState<ListingWithScore | null>(null);
    const [dislikeReason, setDislikeReason] = useState('too_expensive');
    const [customReason, setCustomReason] = useState('');
    const [imageIndex, setImageIndex] = useState(0);

    const observerTarget = useRef<HTMLDivElement>(null);

    // Load initial batch
    useEffect(() => {
        if (listings.length === 0 && !loading) {
            loadMore();
        }
    }, []);

    // Reset image index when listing changes
    useEffect(() => {
        setImageIndex(0);
    }, [currentIndex]);

    const currentListing = listings[currentIndex];
    const images = currentListing?.image_urls?.length ? currentListing.image_urls :
        (currentListing?.imageUrl ? [currentListing.imageUrl] : []);
    const remaining = listings.length - currentIndex;

    const onLike = async () => {
        if (!currentListing) return;
        await handleLike(currentListing);
        setFeedbackCount(prev => prev + 1);
    };

    const onDislikeConfirm = async () => {
        if (!pendingDislike) return;
        const reason = dislikeReason === 'other' ? customReason : dislikeReason;
        await handleDislike(pendingDislike, reason);
        setFeedbackCount(prev => prev + 1);
        setDislikeDialogOpen(false);
        setPendingDislike(null);
        setDislikeReason('too_expensive');
        setCustomReason('');
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 60px)', bgcolor: 'background.default' }}>
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 3, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'white' }}>
                <Box>
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>Browse Properties</Typography>
                    <Typography variant="caption" color="text.secondary">
                        {feedbackCount} rated • {remaining} in queue {loading && '• Loading...'}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                    <IconButton onClick={refresh} size="small" sx={{ color: 'text.secondary' }} title="Refresh matches">
                        <RefreshIcon />
                    </IconButton>
                </Stack>
            </Box>

            {/* Loading bar */}
            {loading && <LinearProgress sx={{ bgcolor: 'rgba(16,163,127,0.1)', '& .MuiLinearProgress-bar': { bgcolor: '#10a37f' } }} />}

            {/* Main content */}
            <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
                <Box sx={{ maxWidth: 800, mx: 'auto' }}>
                    {loading && !currentListing ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 8 }}>
                            <CircularProgress sx={{ color: '#10a37f' }} />
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Finding your best matches...</Typography>
                        </Box>
                    ) : currentListing ? (
                        <Card elevation={2} sx={{ borderRadius: 3, overflow: 'hidden' }}>
                            {/* Image carousel */}
                            <Box sx={{ position: 'relative', height: 350, bgcolor: '#1a1a1a' }}>
                                {images.length > 0 ? (
                                    <Box
                                        component="img"
                                        src={images[imageIndex]}
                                        alt={currentListing.title}
                                        sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'grey.500' }}>
                                        No Images
                                    </Box>
                                )}

                                {/* Image navigation */}
                                {images.length > 1 && (
                                    <>
                                        <IconButton onClick={() => setImageIndex(i => (i - 1 + images.length) % images.length)}
                                            sx={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: 'white' } }}>
                                            <ChevronLeftIcon />
                                        </IconButton>
                                        <IconButton onClick={() => setImageIndex(i => (i + 1) % images.length)}
                                            sx={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: 'white' } }}>
                                            <ChevronRightIcon />
                                        </IconButton>
                                        <Box sx={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', bgcolor: 'rgba(0,0,0,0.7)', color: 'white', px: 2, py: 0.5, borderRadius: 2, fontSize: 12 }}>
                                            {imageIndex + 1} / {images.length}
                                        </Box>
                                    </>
                                )}

                                {/* Match score badge */}
                                {currentListing.score !== undefined && (
                                    <Box sx={{ position: 'absolute', top: 12, left: 12, bgcolor: '#10a37f', color: 'white', px: 2, py: 0.5, borderRadius: 2, fontWeight: 700, fontSize: 14 }}>
                                        {Math.round(currentListing.score * 100)}% Match
                                    </Box>
                                )}
                            </Box>

                            <CardContent sx={{ p: 3 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                                    <Box>
                                        <Typography variant="h5" sx={{ fontWeight: 700 }}>{currentListing.title}</Typography>
                                        <Typography variant="body2" color="text.secondary">{currentListing.location}</Typography>
                                    </Box>
                                    <Typography variant="h5" sx={{ color: '#10a37f', fontWeight: 700 }}>
                                        £{currentListing.price}<Typography component="span" variant="body2" color="text.secondary">/mo</Typography>
                                    </Typography>
                                </Box>

                                {/* Tags */}
                                <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', gap: 0.5 }}>
                                    {currentListing.room_type && <Chip label={currentListing.room_type} size="small" />}
                                    {currentListing.bills_included === 'Yes' && <Chip label="Bills inc." size="small" color="success" variant="outlined" />}
                                    {currentListing.couples_ok === 'Yes' && <Chip label="Couples OK" size="small" variant="outlined" />}
                                    {currentListing.pets_ok === 'Yes' && <Chip label="Pets OK" size="small" variant="outlined" />}
                                    {currentListing.available && <Chip label={`Avail: ${currentListing.available}`} size="small" variant="outlined" />}
                                </Stack>

                                {/* Description */}
                                <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
                                    {currentListing.summary}
                                </Typography>

                                {/* AI reasoning */}
                                {currentListing.reasoning && (
                                    <Alert severity="info" sx={{ mb: 2, '& .MuiAlert-message': { fontSize: 13 } }}>
                                        <strong>Why we matched:</strong> {currentListing.reasoning}
                                    </Alert>
                                )}

                                <Button href={currentListing.url} target="_blank" rel="noopener" endIcon={<OpenInNewIcon />} fullWidth variant="outlined" sx={{ mb: 3, borderRadius: 2 }}>
                                    View on SpareRoom
                                </Button>

                                {/* Action buttons */}
                                <Box sx={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
                                    <Button
                                        variant="contained"
                                        onClick={() => { setPendingDislike(currentListing); setDislikeDialogOpen(true); }}
                                        startIcon={<ThumbDownIcon />}
                                        sx={{ width: 140, height: 48, bgcolor: '#fee2e2', color: '#dc2626', fontWeight: 600, borderRadius: 3, '&:hover': { bgcolor: '#fecaca' } }}
                                    >
                                        Pass
                                    </Button>
                                    <Button
                                        variant="contained"
                                        onClick={onLike}
                                        startIcon={<ThumbUpIcon />}
                                        sx={{ width: 140, height: 48, bgcolor: '#10a37f', color: 'white', fontWeight: 600, borderRadius: 3, '&:hover': { bgcolor: '#0d8a6a' } }}
                                    >
                                        Like
                                    </Button>
                                </Box>
                            </CardContent>
                        </Card>
                    ) : (
                        <Box sx={{ textAlign: 'center', py: 8 }}>
                            <Typography variant="h6" color="text.secondary">No more properties to show</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>Check back later for new listings!</Typography>
                            <Button variant="outlined" onClick={refresh} startIcon={<RefreshIcon />} sx={{ borderColor: '#10a37f', color: '#10a37f' }}>
                                Refresh
                            </Button>
                        </Box>
                    )}

                    <Box ref={observerTarget} sx={{ height: 20, mt: 2 }} />
                </Box>
            </Box>

            <Dialog open={dislikeDialogOpen} onClose={() => setDislikeDialogOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle>Why isn't this a match?</DialogTitle>
                <DialogContent>
                    <RadioGroup value={dislikeReason} onChange={(e) => setDislikeReason(e.target.value)}>
                        <FormControlLabel value="too_expensive" control={<Radio />} label="Too expensive" />
                        <FormControlLabel value="wrong_location" control={<Radio />} label="Wrong location" />
                        <FormControlLabel value="poor_quality" control={<Radio />} label="Poor quality/condition" />
                        <FormControlLabel value="wrong_type" control={<Radio />} label="Wrong property type" />
                        <FormControlLabel value="other" control={<Radio />} label="Other" />
                    </RadioGroup>
                    {dislikeReason === 'other' && (
                        <TextField fullWidth multiline rows={2} placeholder="Tell us more..." value={customReason}
                            onChange={(e) => setCustomReason(e.target.value)} sx={{ mt: 2 }} />
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDislikeDialogOpen(false)}>Cancel</Button>
                    <Button onClick={onDislikeConfirm} variant="contained" sx={{ bgcolor: '#10a37f' }}>Confirm</Button>
                </DialogActions>
            </Dialog>


        </Box>
    );
}
