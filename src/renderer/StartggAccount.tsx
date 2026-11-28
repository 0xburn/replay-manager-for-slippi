import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
export default function StartggAccount({
  onRefresh,
}: {
  onRefresh?: () => void;
}) {
  const [status, setStatus] = useState<{
    connected: boolean;
    handle: string | null;
  }>();
  const [busy, setBusy] = useState(true),
    [error, setError] = useState('');
  const refresh = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await window.electron.luckyConnection();
      setStatus(result.startgg);
      onRefresh?.();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not read Start.gg connection.',
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  return (
    <Stack
      spacing={1.5}
      sx={{ mb: 3, p: 2, border: '1px solid #293242', borderRadius: '12px' }}
    >
      <Typography fontWeight={650}>Start.gg account</Typography>
      {busy ? (
        <CircularProgress size={20} aria-label="Checking Start.gg connection" />
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : (
        <Typography color="text.secondary">
          {status?.connected
            ? `Connected${status.handle ? ` as ${status.handle}` : ''}`
            : 'Connect Start.gg in your Lucky Stats account to manage tournaments.'}
        </Typography>
      )}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button onClick={() => window.electron.luckyOpenAccount()}>
          Account settings
        </Button>
        <Button disabled={busy} onClick={refresh}>
          Refresh connection
        </Button>
      </Stack>
    </Stack>
  );
}
