import { useState } from 'react';
import {
    Box,
    Dialog,
    DialogContent,
    Typography,
    IconButton,
    Card,
    CardContent,
    Button,
    Chip,
    Stack,
    Link,
    LinearProgress,
    Radio,
    RadioGroup,
    FormControlLabel,
    TextField,
    Grid,
    Collapse,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import CelebrationIcon from '@mui/icons-material/Celebration';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import BedIcon from '@mui/icons-material/Bed';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PaymentsIcon from '@mui/icons-material/Payments';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import HomeIcon from '@mui/icons-material/Home';
import GroupIcon from '@mui/icons-material/Group';
import PetsIcon from '@mui/icons-material/Pets';
import ChairIcon from '@mui/icons-material/Chair';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { ListingWithScore } from '../types';
import { useUserListings } from '../hooks/useUserListings';

interface ResultsModalProps {
    open: boolean;
    onClose: () => void;
    listings: ListingWithScore[];
    loading: boolean;
    onSave: (listing: ListingWithScore) => void;
    onReject: (listingId: string) => void;
    isLoggedIn: boolean;
    onLoginPrompt: () => void;
    onSetupAlerts?: () => void;
}

const FEEDBACK_TARGET = 10;

export default function ResultsModal({
    open,
    onClose,
    listings,
    loading,
    onSave,
    onReject,
    isLoggedIn,
    onLoginPrompt,
    onSetupAlerts,
}: ResultsModalProps) {
    const [processedIds, setProcessedIds] = useState<Set<string>>(new Set());
    const [feedbackCount, setFeedbackCount] = useState(0);
    const [showMilestone, setShowMilestone] = useState(false);
    const [dislikeDialogOpen, setDislikeDialogOpen] = useState(false);
    const [pendingDislike, setPendingDislike] = useState<ListingWithScore | null>(null);
    const [dislikeReason, setDislikeReason] = useState('too_expensive');
    const [customReason, setCustomReason] = useState('');
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [showDescription, setShowDescription] = useState(false);
    const { saveFeedback } = useUserListings();

    const feed = listings.filter(l => !processedIds.has(l.id));
    const currentListing = feed[0];
    const currentPosition = feedbackCount + 1;
    const progressPercent = (feedbackCount / FEEDBACK_TARGET) * 100;

    // Get images for current listing
    const images = currentListing?.image_urls?.length ? currentListing.image_urls :
        (currentListing?.imageUrl ? [currentListing.imageUrl] : []);

    const handleAction = (isLike: boolean) => {
        if (!currentListing) return;
        if (!isLoggedIn) {
            onLoginPrompt();
            return;
        }
        if (!isLike) {
            setPendingDislike(currentListing);
            setDislikeDialogOpen(true);
            return;
        }
        processAction(currentListing, true);
    };

    const processAction = async (listing: ListingWithScore, isLike: boolean, reason?: string) => {
        setProcessedIds(prev => new Set([...prev, listing.id]));
        setFeedbackCount(prev => prev + 1);
        setCurrentImageIndex(0);
        setShowDescription(false);

        if (isLike) onSave(listing);
        else onReject(listing.id);

        try {
            await saveFeedback(listing.id, isLike ? 'like' : 'dislike', isLike ? listing : null, isLike ? undefined : reason);
        } catch (err) {
            console.error('Failed to save feedback:', err);
        }

        if (feedbackCount + 1 >= FEEDBACK_TARGET) {
            setShowMilestone(true);
        }
    };

    const handleDislikeConfirm = () => {
        if (!pendingDislike) return;
        const reason = dislikeReason === 'other' ? customReason : dislikeReason;
        processAction(pendingDislike, false, reason);
        setDislikeDialogOpen(false);
        setPendingDislike(null);
        setDislikeReason('too_expensive');
        setCustomReason('');
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (dislikeDialogOpen) return;
        if (e.key === 'ArrowLeft') handleAction(false);
        if (e.key === 'ArrowRight') handleAction(true);
    };

    const nextImage = () => setCurrentImageIndex(i => (i + 1) % images.length);
    const prevImage = () => setCurrentImageIndex(i => (i - 1 + images.length) % images.length);

    const hasMore = feed.length > 0;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="lg"
            fullWidth
            onKeyDown={handleKeyDown}
            PaperProps={{
                sx: {
                    bgcolor: '#f8fafc',
                    height: '95vh',
                    maxHeight: 1000,
                    m: 1,
                    borderRadius: 3,
                    overflow: 'hidden',
                }
            }}
        >
            {/* Header with Progress */}
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'white',
                flexShrink: 0,
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 3, py: 1.5 }}>
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 700, color: '#1a1a1a' }}>
                            Rate Your Top Matches
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Help us learn your preferences by rating {FEEDBACK_TARGET} properties
                        </Typography>
                    </Box>
                    <IconButton onClick={onClose} size="small">
                        <CloseIcon />
                    </IconButton>
                </Box>

                <Box sx={{ px: 3, pb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="caption" sx={{ fontWeight: 600, color: '#10a37f' }}>
                            Progress: {feedbackCount} of {FEEDBACK_TARGET}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {Math.max(0, FEEDBACK_TARGET - feedbackCount)} remaining
                        </Typography>
                    </Box>
                    <LinearProgress
                        variant="determinate"
                        value={progressPercent}
                        sx={{
                            height: 6,
                            borderRadius: 3,
                            bgcolor: 'rgba(16,163,127,0.1)',
                            '& .MuiLinearProgress-bar': { bgcolor: '#10a37f', borderRadius: 3 }
                        }}
                    />
                </Box>
            </Box>

            <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                {loading ? (
                    <Box sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                        <LinearProgress sx={{ width: '100%', maxWidth: 300, bgcolor: 'rgba(16,163,127,0.1)', '& .MuiLinearProgress-bar': { bgcolor: '#10a37f' } }} />
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                            Finding your top 10 matches...
                        </Typography>
                    </Box>
                ) : showMilestone ? (
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                        <Box sx={{ mb: 3, p: 3, bgcolor: '#f0fdf4', borderRadius: '50%' }}>
                            <CelebrationIcon sx={{ fontSize: 48, color: '#10a37f' }} />
                        </Box>
                        <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                            Amazing! You've rated {feedbackCount} properties
                        </Typography>
                        <Typography variant="body1" color="text.secondary" sx={{ mb: 4, maxWidth: 400 }}>
                            We're learning what you like. Set up daily alerts to get notified about new matches!
                        </Typography>
                        <Stack spacing={2} sx={{ width: '100%', maxWidth: 300 }}>
                            {onSetupAlerts && (
                                <Button variant="contained" size="large" startIcon={<NotificationsActiveIcon />}
                                    onClick={() => { onSetupAlerts(); onClose(); }}
                                    sx={{ bgcolor: '#10a37f', '&:hover': { bgcolor: '#0d8a6a' } }}>
                                    Set Up Daily Alerts
                                </Button>
                            )}
                            <Button variant="outlined" onClick={onClose} sx={{ borderColor: '#10a37f', color: '#10a37f' }}>
                                Return to Chat
                            </Button>
                        </Stack>
                    </Box>
                ) : !hasMore ? (
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                        <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
                            You've reviewed all matches!
                        </Typography>
                        <Button variant="outlined" onClick={onClose} sx={{ borderColor: '#10a37f', color: '#10a37f' }}>
                            Return to Chat
                        </Button>
                    </Box>
                ) : (
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {/* Position indicator */}
                        <Typography variant="overline" sx={{ textAlign: 'center', py: 1, color: 'text.secondary', fontWeight: 600, flexShrink: 0 }}>
                            Property {currentPosition} of {Math.min(listings.length, FEEDBACK_TARGET)}
                        </Typography>

                        {/* Main content - horizontal layout */}
                        <Box sx={{ flex: 1, display: 'flex', gap: 2, px: 2, overflow: 'hidden' }}>
                            {/* Left: Image Gallery */}
                            <Box sx={{ width: '50%', display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {/* Main Image */}
                                <Box sx={{ position: 'relative', flex: 1, bgcolor: '#1a1a1a', borderRadius: 3, overflow: 'hidden', minHeight: 300 }}>
                                    {images.length > 0 ? (
                                        <Box
                                            component="img"
                                            src={images[currentImageIndex]}
                                            alt={`${currentListing.title} - Image ${currentImageIndex + 1}`}
                                            sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                        />
                                    ) : (
                                        <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'grey.500' }}>
                                            No Images Available
                                        </Box>
                                    )}

                                    {/* Navigation arrows */}
                                    {images.length > 1 && (
                                        <>
                                            <IconButton onClick={prevImage} sx={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: 'white' } }}>
                                                <ChevronLeftIcon />
                                            </IconButton>
                                            <IconButton onClick={nextImage} sx={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: 'white' } }}>
                                                <ChevronRightIcon />
                                            </IconButton>
                                        </>
                                    )}

                                    {/* Image counter */}
                                    {images.length > 1 && (
                                        <Box sx={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', bgcolor: 'rgba(0,0,0,0.7)', color: 'white', px: 2, py: 0.5, borderRadius: 2, fontSize: 12 }}>
                                            {currentImageIndex + 1} / {images.length}
                                        </Box>
                                    )}

                                    {/* Match score badge */}
                                    {currentListing.score !== undefined && (
                                        <Box sx={{ position: 'absolute', top: 12, left: 12, bgcolor: '#10a37f', color: 'white', px: 2, py: 0.5, borderRadius: 2, fontWeight: 700, fontSize: 14 }}>
                                            {Math.round(currentListing.score * 100)}% Match
                                        </Box>
                                    )}
                                </Box>

                                {/* Thumbnail strip */}
                                {images.length > 1 && (
                                    <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }}>
                                        {images.slice(0, 6).map((img, idx) => (
                                            <Box
                                                key={idx}
                                                onClick={() => setCurrentImageIndex(idx)}
                                                sx={{
                                                    width: 60,
                                                    height: 45,
                                                    borderRadius: 1,
                                                    overflow: 'hidden',
                                                    cursor: 'pointer',
                                                    border: idx === currentImageIndex ? '2px solid #10a37f' : '2px solid transparent',
                                                    opacity: idx === currentImageIndex ? 1 : 0.6,
                                                    flexShrink: 0,
                                                    '&:hover': { opacity: 1 }
                                                }}
                                            >
                                                <Box component="img" src={img} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            </Box>
                                        ))}
                                        {images.length > 6 && (
                                            <Box sx={{ width: 60, height: 45, borderRadius: 1, bgcolor: 'grey.200', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <Typography variant="caption" color="text.secondary">+{images.length - 6}</Typography>
                                            </Box>
                                        )}
                                    </Box>
                                )}
                            </Box>

                            {/* Right: Details */}
                            <Card sx={{ width: '50%', display: 'flex', flexDirection: 'column', borderRadius: 3, overflow: 'hidden' }}>
                                <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 2.5, overflow: 'auto' }}>
                                    {/* Title and Price */}
                                    <Box sx={{ mb: 2 }}>
                                        <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>{currentListing.title}</Typography>
                                        <Typography variant="h4" sx={{ color: '#10a37f', fontWeight: 700 }}>
                                            £{currentListing.price}<Typography component="span" variant="body1" color="text.secondary">/month</Typography>
                                        </Typography>
                                    </Box>

                                    {/* Key Details Grid */}
                                    <Grid container spacing={1} sx={{ mb: 2 }}>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<LocationOnIcon />} label="Location" value={currentListing.location} />
                                        </Grid>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<BedIcon />} label="Room" value={currentListing.room_type || 'Room'} />
                                        </Grid>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<HomeIcon />} label="Property" value={currentListing.property_type || 'Flat'} />
                                        </Grid>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<CalendarMonthIcon />} label="Available" value={currentListing.available || 'Now'} />
                                        </Grid>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<PaymentsIcon />} label="Bills" value={currentListing.bills_included === 'Yes' ? 'Included' : 'Not included'} />
                                        </Grid>
                                        <Grid size={{ xs: 6 }}>
                                            <DetailItem icon={<ChairIcon />} label="Furnishing" value={currentListing.furnishings || 'Unknown'} />
                                        </Grid>
                                    </Grid>

                                    {/* Tags */}
                                    <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', gap: 0.5 }}>
                                        {currentListing.couples_ok === 'Yes' && <Chip icon={<GroupIcon sx={{ fontSize: 16 }} />} label="Couples OK" size="small" color="success" variant="outlined" />}
                                        {currentListing.pets_ok === 'Yes' && <Chip icon={<PetsIcon sx={{ fontSize: 16 }} />} label="Pets OK" size="small" color="success" variant="outlined" />}
                                        {currentListing.minimum_term && <Chip label={`Min: ${currentListing.minimum_term}`} size="small" variant="outlined" />}
                                        {currentListing.deposit && <Chip label={`Deposit: £${currentListing.deposit}`} size="small" variant="outlined" />}
                                    </Stack>

                                    {/* AI Reasoning */}
                                    {currentListing.reasoning && (
                                        <Box sx={{ p: 2, bgcolor: '#f0fdf4', borderRadius: 2, mb: 2, border: '1px solid #bbf7d0' }}>
                                            <Typography variant="body2" sx={{ color: '#166534' }}>
                                                <strong>Why we matched this:</strong> {currentListing.reasoning}
                                            </Typography>
                                        </Box>
                                    )}

                                    {/* Expandable Description */}
                                    <Box sx={{ mb: 2 }}>
                                        <Button
                                            onClick={() => setShowDescription(!showDescription)}
                                            endIcon={showDescription ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                                            sx={{ color: 'text.secondary', textTransform: 'none', p: 0, mb: 1 }}
                                        >
                                            {showDescription ? 'Hide description' : 'Show full description'}
                                        </Button>
                                        <Collapse in={showDescription}>
                                            <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, maxHeight: 200, overflow: 'auto' }}>
                                                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                                                    {currentListing.summary || currentListing.detail || 'No description available.'}
                                                </Typography>
                                            </Box>
                                        </Collapse>
                                    </Box>

                                    <Button component={Link} href={currentListing.url} target="_blank" rel="noopener"
                                        endIcon={<OpenInNewIcon />} fullWidth variant="outlined"
                                        sx={{ borderRadius: 2, textTransform: 'none', mt: 'auto' }}>
                                        View on SpareRoom
                                    </Button>
                                </CardContent>
                            </Card>
                        </Box>

                        {/* Action Buttons */}
                        <Box sx={{ display: 'flex', gap: 3, justifyContent: 'center', py: 2, flexShrink: 0 }}>
                            <Button
                                variant="contained"
                                onClick={() => handleAction(false)}
                                startIcon={<CloseIcon sx={{ fontSize: 24 }} />}
                                sx={{
                                    width: 160,
                                    height: 52,
                                    bgcolor: '#fee2e2',
                                    color: '#dc2626',
                                    fontSize: 15,
                                    fontWeight: 700,
                                    borderRadius: 3,
                                    boxShadow: '0 4px 12px rgba(220,38,38,0.2)',
                                    '&:hover': { bgcolor: '#fecaca', transform: 'scale(1.02)' },
                                    transition: 'all 0.2s',
                                }}
                            >
                                Not for me
                            </Button>

                            <Button
                                variant="contained"
                                onClick={() => handleAction(true)}
                                startIcon={<CheckIcon sx={{ fontSize: 24 }} />}
                                sx={{
                                    width: 160,
                                    height: 52,
                                    bgcolor: '#10a37f',
                                    color: 'white',
                                    fontSize: 15,
                                    fontWeight: 700,
                                    borderRadius: 3,
                                    boxShadow: '0 4px 12px rgba(16,163,127,0.3)',
                                    '&:hover': { bgcolor: '#0d8a6a', transform: 'scale(1.02)' },
                                    transition: 'all 0.2s',
                                }}
                            >
                                I like it!
                            </Button>
                        </Box>
                    </Box>
                )}
            </DialogContent>

            {/* Dislike Reason Dialog */}
            <Dialog open={dislikeDialogOpen} onClose={() => setDislikeDialogOpen(false)} maxWidth="xs" fullWidth>
                <Box sx={{ p: 3 }}>
                    <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>Why isn't this a match?</Typography>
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
                    <Box sx={{ display: 'flex', gap: 2, mt: 3 }}>
                        <Button onClick={() => setDislikeDialogOpen(false)} sx={{ flex: 1 }}>Cancel</Button>
                        <Button onClick={handleDislikeConfirm} variant="contained" sx={{ flex: 1, bgcolor: '#10a37f' }}>Confirm</Button>
                    </Box>
                </Box>
            </Dialog>
        </Dialog>
    );
}

function DetailItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, bgcolor: '#f8fafc', borderRadius: 1.5 }}>
            <Box sx={{ color: '#10a37f', display: 'flex' }}>{icon}</Box>
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>{label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</Typography>
            </Box>
        </Box>
    );
}
