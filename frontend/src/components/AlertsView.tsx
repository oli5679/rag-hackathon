import { useState } from 'react';
import {
    Box,
    Typography,
    Button,
    Switch,
    FormControlLabel,
    CircularProgress,
    Container,
    Paper,
} from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EmailIcon from '@mui/icons-material/Email';
import { useEmailAlerts } from '../hooks/useEmailAlerts';
import { useJourneyState } from '../hooks/useJourneyState';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

interface AlertsViewProps {
    searchCriteria?: Record<string, unknown>;
}

export default function AlertsView({ searchCriteria }: AlertsViewProps) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { alert, loading, saving, isEnabled, saveAlert } = useEmailAlerts();
    const { updateState: updateJourneyState } = useJourneyState();

    const [enabled, setEnabled] = useState(true);
    const [saved, setSaved] = useState(false);

    // Sync local state with loaded alert
    const displayEnabled = alert ? isEnabled : enabled;

    const handleSave = async () => {
        const { error } = await saveAlert(displayEnabled, searchCriteria);

        if (!error) {
            // Only mark journey step complete when ENABLING alerts
            if (displayEnabled) {
                await updateJourneyState({ has_setup_alerts: true }).catch(() => { });
                // Navigate to discover after completing onboarding
                setTimeout(() => navigate('/discover'), 500);
            }

            setSaved(true);
            setTimeout(() => {
                setSaved(false);
            }, 2000);
        }
    };

    const handleToggle = async (checked: boolean) => {
        setEnabled(checked);
        // Auto-save when toggle changes
        const { error } = await saveAlert(checked, searchCriteria);
        if (!error) {
            // Only update journey state when ACTIVATING alerts, not deactivating
            if (checked) {
                updateJourneyState({ has_setup_alerts: true }).catch(() => { });
            }
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        }
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                <CircularProgress sx={{ color: '#10a37f' }} />
            </Box>
        );
    }

    return (
        <Box sx={{ flex: 1, overflow: 'auto', p: 3, bgcolor: '#f8fafc' }}>
            <Container maxWidth="sm">
                <Box sx={{ mb: 4, textAlign: 'center' }}>
                    <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                        Email Alerts
                    </Typography>
                    <Typography color="text.secondary" sx={{ mb: 2 }}>
                        Stay updated with the latest properties matching your search
                    </Typography>
                    {user?.email && (
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, px: 2, py: 0.75, bgcolor: 'background.paper', borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                            <EmailIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                {user.email}
                            </Typography>
                        </Box>
                    )}
                </Box>

                <Paper sx={{ p: 4, borderRadius: 3, boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                    <Box sx={{ textAlign: 'center', mb: 4 }}>
                        <Box sx={{
                            width: 64,
                            height: 64,
                            bgcolor: !alert ? '#f3f4f6' : (displayEnabled ? '#e6f4f1' : '#fef3f2'),
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            mx: 'auto',
                            mb: 2
                        }}>
                            <NotificationsActiveIcon sx={{
                                fontSize: 32,
                                color: !alert ? 'grey.300' : (displayEnabled ? '#10a37f' : '#dc2626')
                            }} />
                        </Box>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
                            {!alert ? 'Alerts not configured' : (displayEnabled ? 'Alerts active' : 'Alerts paused')}
                        </Typography>
                        {alert?.last_sent_at && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                Last sent: {new Date(alert.last_sent_at).toLocaleDateString()}
                                {alert.sent_count > 0 && ` (${alert.sent_count} total sent)`}
                            </Typography>
                        )}
                    </Box>

                    {saved ? (
                        <Box sx={{
                            p: 2,
                            bgcolor: '#f0fdf4',
                            borderRadius: 2,
                            border: '1px solid #bbf7d0',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            justifyContent: 'center',
                            mb: 3
                        }}>
                            <CheckCircleIcon sx={{ color: '#166534' }} />
                            <Typography variant="body2" sx={{ color: '#166534', fontWeight: 500 }}>
                                Settings saved successfully!
                            </Typography>
                        </Box>
                    ) : (
                        <Box sx={{
                            p: 3,
                            bgcolor: 'background.paper',
                            borderRadius: 2,
                            border: '1px solid',
                            borderColor: 'divider',
                            mb: 4,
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
                                        <Typography variant="body1" sx={{ fontWeight: 600 }}>
                                            Daily Digest
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Receive a summary of new matches once per day
                                        </Typography>
                                    </Box>
                                }
                                sx={{ alignItems: 'flex-start', m: 0, width: '100%', justifyContent: 'space-between', flexDirection: 'row-reverse' }}
                            />
                        </Box>
                    )}

                    <Button
                        fullWidth
                        variant="contained"
                        onClick={handleSave}
                        disabled={saving}
                        size="large"
                        sx={{
                            bgcolor: '#10a37f',
                            color: 'white',
                            py: 1.5,
                            borderRadius: 2,
                            textTransform: 'none',
                            fontWeight: 600,
                            fontSize: '1rem',
                            '&:hover': { bgcolor: '#0d8a6a' },
                        }}
                    >
                        {saving ? <CircularProgress size={24} sx={{ color: 'white' }} /> : 'Save Preferences'}
                    </Button>
                </Paper>
            </Container>
        </Box>
    );
}
