import {
    Box,
    Dialog,
    DialogContent,
    Typography,
    IconButton,
    Card,
    CardMedia,
    CardContent,
    Button,
    Chip,
    Grid,
    Stack,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FavoriteIcon from '@mui/icons-material/Favorite';
import type { UserListing } from '../hooks/useUserListings';

interface LikedPropertiesModalProps {
    open: boolean;
    onClose: () => void;
    listings: UserListing[];
    onRemove: (propertyId: string) => void;
}

export default function LikedPropertiesModal({
    open,
    onClose,
    listings,
    onRemove,
}: LikedPropertiesModalProps) {
    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    bgcolor: '#f8fafc',
                    height: '80vh',
                    maxHeight: 800,
                    m: 2,
                    borderRadius: 3,
                    overflow: 'hidden',
                }
            }}
        >
            {/* Header */}
            <Box sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 3,
                py: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'white',
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <FavoriteIcon sx={{ color: '#ef4444' }} />
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        Your Liked Properties ({listings.length})
                    </Typography>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <CloseIcon />
                </IconButton>
            </Box>

            <DialogContent sx={{ p: 3 }}>
                {listings.length === 0 ? (
                    <Box sx={{ textAlign: 'center', py: 8 }}>
                        <FavoriteIcon sx={{ fontSize: 48, color: 'grey.300', mb: 2 }} />
                        <Typography variant="h6" color="text.secondary">
                            No liked properties yet
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            Start swiping to save properties you like!
                        </Typography>
                    </Box>
                ) : (
                    <Grid container spacing={2}>
                        {listings.map((saved) => {
                            const listing = saved.listing_data as Record<string, unknown> | null;
                            if (!listing) return null;

                            return (
                                <Grid size={{ xs: 12, sm: 6 }} key={saved.id}>
                                    <Card sx={{ display: 'flex', flexDirection: 'column', height: '100%', borderRadius: 2 }}>
                                        {/* Image */}
                                        <Box sx={{ position: 'relative', height: 140 }}>
                                            {listing.imageUrl ? (
                                                <CardMedia
                                                    component="img"
                                                    image={listing.imageUrl as string}
                                                    alt={listing.title as string}
                                                    sx={{ height: '100%', objectFit: 'cover' }}
                                                />
                                            ) : (
                                                <Box sx={{ height: '100%', bgcolor: 'grey.200', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <Typography variant="body2" color="text.secondary">No image</Typography>
                                                </Box>
                                            )}
                                            {/* Remove button */}
                                            <IconButton
                                                onClick={() => onRemove(saved.property_id)}
                                                size="small"
                                                sx={{
                                                    position: 'absolute',
                                                    top: 8,
                                                    right: 8,
                                                    bgcolor: 'rgba(255,255,255,0.9)',
                                                    '&:hover': { bgcolor: 'white', color: '#ef4444' }
                                                }}
                                            >
                                                <DeleteOutlineIcon fontSize="small" />
                                            </IconButton>
                                        </Box>

                                        <CardContent sx={{ flex: 1, p: 2 }}>
                                            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>
                                                {listing.title as string}
                                            </Typography>
                                            <Typography variant="h6" sx={{ color: '#10a37f', fontWeight: 700, mb: 1 }}>
                                                £{listing.price}/month
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                                {listing.location as string}
                                            </Typography>

                                            <Stack direction="row" spacing={0.5} sx={{ mb: 2, flexWrap: 'wrap', gap: 0.5 }}>
                                                {listing.room_type && <Chip label={listing.room_type as string} size="small" variant="outlined" />}
                                                {listing.bills_included === 'Yes' && <Chip label="Bills inc." size="small" color="success" variant="outlined" />}
                                            </Stack>

                                            <Button
                                                component="a"
                                                href={listing.url as string}
                                                target="_blank"
                                                rel="noopener"
                                                endIcon={<OpenInNewIcon />}
                                                fullWidth
                                                variant="outlined"
                                                size="small"
                                                sx={{ borderRadius: 2, textTransform: 'none' }}
                                            >
                                                View on SpareRoom
                                            </Button>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            );
                        })}
                    </Grid>
                )}
            </DialogContent>
        </Dialog>
    );
}
