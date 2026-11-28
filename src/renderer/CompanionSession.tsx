import { PropsWithChildren, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { OpenInNew } from '@mui/icons-material';
import { LuckySnapshot } from '../common/luckyStats';
import logo from '../../assets/l7-mark.png';

export default function CompanionSession({ children }: PropsWithChildren) {
  const [snapshot, setSnapshot] = useState<LuckySnapshot>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const next = await window.electron.luckyStatus();
        if (active) setSnapshot(next);
      } catch {
        if (active)
          setError(
            'Could not read your account connection. Restart the app and try again.',
          );
      }
    };
    poll();
    const timer = setInterval(poll, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const pending = ['waiting', 'connecting'].includes(
    snapshot?.login?.state || '',
  );

  const login = async () => {
    setBusy(true);
    setError('');
    try {
      await (pending
        ? window.electron.luckyLoginCancel()
        : window.electron.luckyLogin());
      setSnapshot(await window.electron.luckyStatus());
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not start login. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (snapshot?.connected) return <>{children}</>;

  return (
    <Box
      component="main"
      sx={{
        height: '100%',
        overflowY: 'auto',
        display: 'grid',
        placeItems: 'center',
        p: 4,
        background:
          'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(52,211,153,0.08), transparent 70%)',
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 420,
          p: 4,
          borderRadius: '20px',
          borderColor: 'rgba(255,255,255,0.1)',
          background: '#0f1117',
          boxShadow: '0 24px 72px rgba(0,0,0,0.55)',
        }}
      >
        <Stack spacing={3} alignItems="center" textAlign="center">
          <Box
            component="img"
            src={logo}
            alt="Lucky Stats"
            sx={{ width: 64, height: 64, objectFit: 'contain' }}
          />
          <Box>
            <Typography component="h1" variant="h5">
              Lucky Stats Live
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              Live advanced analytics and tournament reporting.
            </Typography>
          </Box>
          {!snapshot && !error ? (
            <CircularProgress
              size={28}
              aria-label="Checking account connection"
            />
          ) : (
            <Stack spacing={2} sx={{ width: '100%' }}>
              {(error || snapshot?.login?.message || snapshot?.error) && (
                <Alert severity="error" sx={{ textAlign: 'left' }}>
                  {error || snapshot?.login?.message || snapshot?.error}
                </Alert>
              )}
              <Button
                variant={pending ? 'outlined' : 'contained'}
                size="large"
                fullWidth
                disabled={busy}
                endIcon={
                  busy ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : pending ? undefined : (
                    <OpenInNew fontSize="small" />
                  )
                }
                onClick={login}
              >
                {busy
                  ? 'Working…'
                  : pending
                  ? 'Cancel login'
                  : 'Login with Lucky Stats'}
              </Button>
              {pending && (
                <Typography
                  role="status"
                  variant="body2"
                  color="text.secondary"
                >
                  {snapshot?.login?.state === 'connecting'
                    ? 'Connecting your account…'
                    : 'Complete login in your browser.'}
                </Typography>
              )}
            </Stack>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
