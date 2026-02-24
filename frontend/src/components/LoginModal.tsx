import { useState, FormEvent } from 'react';
import { Box, Button, Typography, Dialog, DialogContent, TextField, CircularProgress } from '@mui/material';
import EmailIcon from '@mui/icons-material/Email';
import EditIcon from '@mui/icons-material/Edit';
import { useAuth } from '../contexts/AuthContext';

interface LoginModalProps {
    open: boolean;
    onClose: () => void;
    pendingMessage?: string;
}

export default function LoginModal({ open, onClose, pendingMessage }: LoginModalProps) {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [emailSent, setEmailSent] = useState(false);
    const [message, setMessage] = useState('');
    const { signInWithMagicLink } = useAuth();

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setMessage('');

        const { error } = await signInWithMagicLink(email, pendingMessage ? { pending_chat_message: pendingMessage } : undefined);

        if (error) {
            setMessage(`Error: ${error.message}`);
            setEmailSent(false);
        } else {
            setEmailSent(true);
        }
        setLoading(false);
    };

    const handleChangeEmail = () => {
        setEmailSent(false);
        setMessage('');
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xs"
            fullWidth
            PaperProps={{
                sx: {
                    bgcolor: 'background.default',
                    p: 1,
                }
            }}
        >
            <DialogContent>
                <Box sx={{ textAlign: 'center', mb: 3 }}>
                    <Box sx={{
                        width: 48,
                        height: 48,
                        borderRadius: '50%',
                        bgcolor: '#f0fdf4',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mx: 'auto',
                        mb: 2,
                    }}>
                        <EmailIcon sx={{ color: '#10a37f' }} />
                    </Box>
                    <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
                        Sign up for free
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Save your favourite listings and get<br />
                        daily email alerts for new matches
                    </Typography>
                </Box>

                {emailSent ? (
                    // Email sent confirmation state
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1, textAlign: 'center' }}>
                            We sent an email to
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500, color: '#10a37f', mb: 3, textAlign: 'center' }}>
                            {email}
                        </Typography>

                        <TextField
                            fullWidth
                            label="Email address"
                            type="email"
                            value={email}
                            disabled
                            size="small"
                            sx={{ mb: 2 }}
                        />

                        <Button
                            fullWidth
                            variant="contained"
                            disabled
                            sx={{
                                py: 1.25,
                                bgcolor: '#6b7280',
                                color: 'white',
                                '&:hover': { bgcolor: '#6b7280' },
                                '&.Mui-disabled': {
                                    bgcolor: '#6b7280',
                                    color: 'white',
                                    opacity: 0.7,
                                },
                            }}
                        >
                            Continue with email
                        </Button>

                        <Button
                            fullWidth
                            variant="text"
                            startIcon={<EditIcon />}
                            onClick={handleChangeEmail}
                            sx={{ mt: 2, color: '#10a37f' }}
                        >
                            Change email
                        </Button>
                    </Box>
                ) : (
                    // Email input state
                    <Box component="form" onSubmit={handleSubmit}>
                        <TextField
                            fullWidth
                            label="Email address"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            size="small"
                            sx={{ mb: 2 }}
                        />

                        <Button
                            fullWidth
                            variant="contained"
                            type="submit"
                            disabled={loading}
                            sx={{
                                py: 1.25,
                                bgcolor: '#10a37f',
                                color: 'white',
                                '&:hover': { bgcolor: '#0d8a6a' },
                            }}
                        >
                            {loading ? <CircularProgress size={20} sx={{ color: 'white' }} /> : 'Continue with email'}
                        </Button>

                        {message && (
                            <Typography
                                variant="body2"
                                sx={{
                                    mt: 2,
                                    textAlign: 'center',
                                    color: message.includes('Error') ? '#dc2626' : '#16a34a',
                                }}
                            >
                                {message}
                            </Typography>
                        )}
                    </Box>
                )}

                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 3 }}>
                    We'll send you a magic link to sign in.<br />
                    No password required.
                </Typography>

                <Button
                    fullWidth
                    onClick={onClose}
                    sx={{ mt: 2, color: 'text.secondary' }}
                >
                    Cancel
                </Button>
            </DialogContent>
        </Dialog>
    );
}
