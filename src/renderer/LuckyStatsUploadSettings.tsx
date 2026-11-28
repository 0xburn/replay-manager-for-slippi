import { useEffect, useState } from 'react';
import {
  Alert,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import { LuckySnapshot } from '../common/luckyStats';

export default function LuckyStatsUploadSettings() {
  const [snapshot, setSnapshot] = useState<LuckySnapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const next = await window.electron.luckyStatus();
        if (active) setSnapshot(next);
      } catch {
        if (active) setError('Could not read upload settings.');
      }
    };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Automatic uploads</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {snapshot?.connected ? (
        <FormControlLabel
          label="Pause automatic uploads"
          control={
            <Switch
              checked={!snapshot.enabled}
              disabled={busy}
              onChange={async (_, paused) => {
                setBusy(true);
                setError('');
                try {
                  await window.electron.luckyEnable(!paused);
                  setSnapshot(await window.electron.luckyStatus());
                } catch {
                  setError('Could not update upload settings.');
                } finally {
                  setBusy(false);
                }
              }}
            />
          }
        />
      ) : (
        <Typography variant="body2" color="text.secondary">
          Log in to upload sets automatically.
        </Typography>
      )}
    </Stack>
  );
}
