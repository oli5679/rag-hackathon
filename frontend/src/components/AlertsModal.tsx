import { useState } from 'react';
import {
    Box,
    Dialog,
    DialogContent,
    Typography,
    Button,
    IconButton,
    Switch,
    FormControlLabel,
    CircularProgress,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useEmailAlerts } from '../hooks/useEmailAlerts';
import { useJourneyState } from '../hooks/useJourneyState';

interface AlertsModalProps {
    open: boolean;
    onClose: () => void;
    searchCriteria?: Record<string, unknown>;
}

export default function AlertsModal({ open, onClose, searchCriteria }: AlertsModalProps) {
    const { alert, loading, saving, isEnabled, saveAlert } = useEmailAlerts();
    const { updateState: updateJourneyState } = useJourneyState();

    const [enabled, setEnabled] = useState(true);
    const [saved, setSaved] = useState(false);

    // Sync local state with loaded alert
    const displayEnabled = alert ? isEnabled : enabled;

    const handleSave = async () => {
        const { error } = await saveAlert(enabled, searchCriteria);

        if (!error) {
            // Mark journey step complete
            updateJourneyState({ has_setup_alerts: true }).catch(() => {});

            setSaved(true);
            setTimeout(() => {
                setSaved(false);
                onClose();
            }, 1500);
        }
    };

    const handleToggle = (checked: boolean) => {
        setEnabled(checked);
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xs"
            fullWidth
            PaperProps={{
                sx: { bgcolor: 'background.default' }
            }}
        >
            <Box sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                p: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <NotificationsActiveIcon sx={{ color: '#10a37f' }} />
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        Email Alerts
                    </Typography>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <CloseIcon />
                </IconButton>
            </Box>

            <DialogContent>
                {loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                        <CircularProgress sx={{ color: '#10a37f' }} />
                    </Box>
                ) : saved ? (
                    <Box sx={{ textAlign: 'center', py: 4 }}>
                        <CheckCircleIcon sx={{ fontSize: 48, color: '#10a37f', mb: 2 }} />
                        <Typography variant="h6" sx={{ fontWeight: 600 }}>
                            Alerts saved!
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            We'll email you daily when new matches are found
                        </Typography>
                    </Box>
                ) : (
                    <>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            Get a daily email when new flats matching your criteria are listed
                        </Typography>

                        {alert?.last_sent_at && (
                            <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
                                Last sent: {new Date(alert.last_sent_at).toLocaleDateString()}
                                {alert.sent_count > 0 && ` (${alert.sent_count} total)`}
                            </Typography>
                        )}

                        <Box sx={{
                            p: 2,
                            bgcolor: 'background.paper',
                            borderRadius: 2,
                            border: '1px solid',
                            borderColor: 'divider',
                            mb: 2,
                        }}>
                            <FormControlLabel
                                control={
                                    <Switch
                                        checked={displayEnabled}
                                        onChange={(e) => handleToggle(e.target.checked)}
                                        sx={{
                                            '& .MuiSwitch-switchBase.Mui-checked': {
                                                color: '#10a37f',
                                            },
                                            '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                                backgroundColor: '#10a37f',
                                            },
                                        }}
                                    />
                                }
                                label={
                                    <Box>
                                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                                            Daily digest
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Receive new matches once per day
                                        </Typography>
                                    </Box>
                                }
                                sx={{ alignItems: 'flex-start', m: 0 }}
                            />
                        </Box>

                        <Button
                            fullWidth
                            variant="contained"
                            onClick={handleSave}
                            disabled={saving}
                            sx={{
                                bgcolor: '#10a37f',
                                color: 'white',
                                py: 1.25,
                                '&:hover': { bgcolor: '#0d8a6a' },
                            }}
                        >
                            {saving ? <CircularProgress size={24} sx={{ color: 'white' }} /> : 'Save'}
                        </Button>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
