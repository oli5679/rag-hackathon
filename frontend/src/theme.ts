import { createTheme } from '@mui/material/styles';

// Clean light theme - OpenAI inspired
export const theme = createTheme({
    palette: {
        mode: 'light',
        primary: {
            main: '#10a37f', // OpenAI green
            contrastText: '#ffffff',
        },
        secondary: {
            main: '#6b6b6b',
        },
        background: {
            default: '#ffffff',
            paper: '#f7f7f8',
        },
        text: {
            primary: '#171717',
            secondary: '#6b6b6b',
        },
        divider: 'rgba(0, 0, 0, 0.08)',
        action: {
            hover: 'rgba(0, 0, 0, 0.04)',
        },
    },
    typography: {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        h1: {
            fontWeight: 600,
            letterSpacing: '-0.02em',
        },
        h2: {
            fontWeight: 600,
            letterSpacing: '-0.01em',
        },
        h4: {
            fontWeight: 600,
            letterSpacing: '-0.01em',
        },
        h5: {
            fontWeight: 500,
        },
        h6: {
            fontWeight: 500,
            fontSize: '1rem',
        },
        body1: {
            lineHeight: 1.6,
        },
        body2: {
            lineHeight: 1.5,
        },
        button: {
            textTransform: 'none',
            fontWeight: 500,
        },
    },
    shape: {
        borderRadius: 8,
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                body: {
                    scrollbarWidth: 'thin',
                    scrollbarColor: '#d4d4d4 #f7f7f8',
                },
            },
        },
        MuiPaper: {
            styleOverrides: {
                root: {
                    backgroundImage: 'none',
                },
            },
        },
        MuiButton: {
            styleOverrides: {
                root: {
                    borderRadius: 6,
                },
                contained: {
                    boxShadow: 'none',
                    '&:hover': {
                        boxShadow: 'none',
                    },
                },
                outlined: {
                    borderColor: 'rgba(0, 0, 0, 0.15)',
                    '&:hover': {
                        borderColor: 'rgba(0, 0, 0, 0.3)',
                        backgroundColor: 'rgba(0, 0, 0, 0.04)',
                    },
                },
            },
        },
        MuiTextField: {
            styleOverrides: {
                root: {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: 'rgba(0, 0, 0, 0.15)',
                        },
                        '&:hover fieldset': {
                            borderColor: 'rgba(0, 0, 0, 0.25)',
                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#10a37f',
                        },
                    },
                },
            },
        },
        MuiDialog: {
            styleOverrides: {
                paper: {
                    backgroundImage: 'none',
                    border: '1px solid rgba(0, 0, 0, 0.1)',
                },
            },
        },
        MuiIconButton: {
            styleOverrides: {
                root: {
                    '&:hover': {
                        backgroundColor: 'rgba(0, 0, 0, 0.04)',
                    },
                },
            },
        },
    },
});
