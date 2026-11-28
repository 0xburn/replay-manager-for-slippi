import { PropsWithChildren } from 'react';
import {
  createTheme,
  CssBaseline,
  GlobalStyles,
  ThemeProvider,
} from '@mui/material';

// Aligned with Lucky Stats dark palette (app/globals.css).
export const luckyTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#34d399',
      light: '#6ee7b7',
      dark: '#10b981',
      contrastText: '#04160e',
    },
    secondary: { main: '#a78bfa', contrastText: '#0f1117' },
    background: { default: '#08090d', paper: '#0f1117' },
    text: { primary: '#eef0f6', secondary: '#8b92a8', disabled: '#5b6175' },
    divider: 'rgba(255,255,255,0.08)',
    success: { main: '#34d399' },
    warning: { main: '#fbbf24' },
    error: { main: '#fb7185' },
    info: { main: '#7dd3fc' },
    action: {
      hover: 'rgba(52,211,153,.08)',
      selected: 'rgba(52,211,153,.14)',
      disabledBackground: '#171b26',
    },
  },
  typography: {
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif',
    fontSize: 13,
    button: { textTransform: 'none', fontWeight: 600, fontSize: 13 },
    h5: { fontSize: 22, fontWeight: 750, letterSpacing: '-.03em' },
    h6: { fontSize: 16, fontWeight: 700, letterSpacing: '-.02em' },
    subtitle1: { fontSize: 14, fontWeight: 650, letterSpacing: '-.01em' },
    subtitle2: { fontSize: 12, fontWeight: 650, letterSpacing: '.01em' },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 9,
          minHeight: 34,
          padding: '6px 14px',
          whiteSpace: 'nowrap',
        },
        containedPrimary: {
          backgroundColor: '#34d399',
          color: '#04160e',
          '&:hover': { backgroundColor: '#2bc48a' },
          '&.Mui-disabled': {
            backgroundColor: '#171b26',
            color: '#5b6175',
          },
        },
        outlined: {
          borderColor: 'rgba(255,255,255,0.14)',
          '&:hover': {
            borderColor: 'rgba(52,211,153,0.45)',
            backgroundColor: 'rgba(52,211,153,0.06)',
          },
        },
        outlinedError: {
          borderColor: 'rgba(251,113,133,0.4)',
          color: '#fb7185',
          backgroundColor: 'rgba(251,113,133,0.08)',
          '&:hover': {
            borderColor: '#fb7185',
            backgroundColor: 'rgba(251,113,133,0.16)',
          },
        },
        sizeSmall: {
          minHeight: 30,
          padding: '4px 10px',
          fontSize: 12,
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 9,
          '&.Mui-focusVisible': {
            outline: '2px solid #34d399',
            outlineOffset: 2,
          },
        },
      },
    },
    MuiButtonBase: {
      styleOverrides: {
        root: {
          '&.Mui-focusVisible': {
            outline: '2px solid #34d399',
            outlineOffset: 2,
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        outlined: {
          borderColor: 'rgba(255,255,255,0.08)',
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 16,
          boxShadow: '0 24px 80px rgba(0,0,0,0.65)',
          maxHeight: 'calc(100dvh - 48px)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          padding: '18px 24px',
          fontSize: 17,
          fontWeight: 700,
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: { padding: '20px 24px', minHeight: 0 },
        dividers: { borderColor: 'rgba(255,255,255,0.08)' },
      },
    },
    MuiDialogActions: {
      styleOverrides: { root: { padding: '14px 24px', gap: 8 } },
    },
    MuiOutlinedInput: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          backgroundColor: '#0a0c12',
          borderRadius: 10,
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(255,255,255,0.22)',
          },
        },
        notchedOutline: { borderColor: 'rgba(255,255,255,0.12)' },
      },
    },
    MuiInputLabel: { defaultProps: { size: 'small' } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          border: '1px solid rgba(255,255,255,0.08)',
          alignItems: 'center',
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.55)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 8, fontWeight: 600 },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: { height: 2, borderRadius: 2 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 42,
          fontWeight: 600,
          fontSize: 13,
        },
      },
    },
    MuiLink: { defaultProps: { underline: 'hover' } },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          background: '#1e2536',
          color: '#eef0f6',
          fontSize: 12,
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.1)',
        },
      },
    },
  },
});

export default function CompanionTheme({ children }: PropsWithChildren) {
  return (
    <ThemeProvider theme={luckyTheme}>
      <CssBaseline />
      <GlobalStyles
        styles={{
          'html, body, #root': { height: '100%', margin: 0 },
          body: {
            background: '#08090d',
            color: '#eef0f6',
            overflow: 'hidden',
          },
          '#root': {
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
          },
          '*': {
            scrollbarWidth: 'thin',
            scrollbarColor: '#2c3345 transparent',
          },
          '::-webkit-scrollbar': { width: 6, height: 6 },
          '::-webkit-scrollbar-thumb': {
            background: '#2c3345',
            borderRadius: 8,
          },
          a: { color: '#6ee7b7' },
          '::selection': { background: 'rgba(52,211,153,0.28)' },
          '@keyframes luckyPulse': {
            '0%, 100%': { opacity: 1 },
            '50%': { opacity: 0.35 },
          },
        }}
      />
      {children}
    </ThemeProvider>
  );
}
