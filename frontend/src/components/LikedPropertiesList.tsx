import {
    Box,
    Typography,
    IconButton,
    Card,
    CardMedia,
    CardContent,
    Button,
    Chip,
    Grid,
    Stack,
    Container,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FavoriteIcon from '@mui/icons-material/Favorite';
import type { UserListing } from '../hooks/useUserListings';

interface LikedPropertiesListProps {
    listings: UserListing[];
    onRemove: (propertyId: string) => void;
}

export default function LikedPropertiesList({
    listings,
    onRemove,
}: LikedPropertiesListProps) {
    return (
        <Box sx={{ flex: 1, overflow: 'auto', p: 3, bgcolor: '#f8fafc' }}>
            <Container maxWidth="lg">
                <Box sx={{ mb: 4, textAlign: 'center' }}>
                    <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                        Your Shortlist
                    </Typography>
                    <Typography color="text.secondary">
                        {listings.length} {listings.length === 1 ? 'property' : 'properties'} saved
                    </Typography>
                </Box>

                {listings.length === 0 ? (
                    <Box sx={{ textAlign: 'center', py: 8, bgcolor: 'white', borderRadius: 4, maxWidth: 600, mx: 'auto' }}>
                        <FavoriteIcon sx={{ fontSize: 64, color: 'grey.200', mb: 2 }} />
                        <Typography variant="h6" color="text.secondary">
                            No properties shortlisted yet
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            Go to <b>Discover</b> to start swiping on matches!
                        </Typography>
                    </Box>
                ) : (
                    <Grid container spacing={3}>
                        {listings.map((saved) => {
                            const listing = saved.listing_data as Record<string, unknown> | null;
                            if (!listing) return null;

                            return (
                                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={saved.id}>
                                    <Card sx={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        height: '100%',
                                        borderRadius: 3,
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                                        transition: 'transform 0.2s, box-shadow 0.2s',
                                        '&:hover': {
                                            transform: 'translateY(-4px)',
                                            boxShadow: '0 12px 24px rgba(0,0,0,0.1)',
                                        }
                                    }}>
                                        {/* Image */}
                                        <Box sx={{ position: 'relative', height: 200 }}>
                                            {listing.imageUrl ? (
                                                <CardMedia
                                                    component="img"
                                                    image={listing.imageUrl as string}
                                                    alt={listing.title as string}
                                                    sx={{ height: '100%', objectFit: 'cover' }}
                                                />
                                            ) : (
                                                <Box sx={{ height: '100%', bgcolor: 'grey.100', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <Typography variant="body2" color="text.secondary">No image</Typography>
                                                </Box>
                                            )}
                                            {/* Remove button */}
                                            <IconButton
                                                onClick={() => onRemove(saved.property_id)}
                                                size="small"
                                                sx={{
                                                    position: 'absolute',
                                                    top: 12,
                                                    right: 12,
                                                    bgcolor: 'rgba(255,255,255,0.95)',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                                                    '&:hover': { bgcolor: 'white', color: '#ef4444' }
                                                }}
                                            >
                                                <DeleteOutlineIcon fontSize="small" />
                                            </IconButton>
                                        </Box>

                                        <CardContent sx={{ flex: 1, p: 2.5 }}>
                                            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5, lineHeight: 1.3, minHeight: 44 }}>
                                                {listing.title as string}
                                            </Typography>
                                            <Typography variant="h6" sx={{ color: '#10a37f', fontWeight: 700, mb: 1 }}>
                                                £{listing.price}/month
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2, display: 'flex', alignItems: 'center' }}>
                                                📍 {listing.location as string}
                                            </Typography>

                                            <Stack direction="row" spacing={0.5} sx={{ mb: 3, flexWrap: 'wrap', gap: 0.5 }}>
                                                {listing.room_type && <Chip label={listing.room_type as string} size="small" sx={{ bgcolor: '#f0fdf4', color: '#166534', border: 'none' }} />}
                                                {listing.bills_included === 'Yes' && <Chip label="Bills inc." size="small" sx={{ bgcolor: '#f0fdf4', color: '#166534', border: 'none' }} />}
                                            </Stack>

                                            <Button
                                                component="a"
                                                href={listing.url as string}
                                                target="_blank"
                                                rel="noopener"
                                                endIcon={<OpenInNewIcon />}
                                                fullWidth
                                                variant="outlined"
                                                size="large"
                                                sx={{
                                                    borderRadius: 2,
                                                    textTransform: 'none',
                                                    borderColor: 'divider',
                                                    color: 'text.primary',
                                                    '&:hover': {
                                                        borderColor: 'text.primary',
                                                        bgcolor: 'transparent'
                                                    }
                                                }}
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
            </Container>
        </Box>
    );
}
