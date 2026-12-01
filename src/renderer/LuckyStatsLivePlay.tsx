import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Check,
  ContentCopy,
  FolderOpen,
  PlayArrow,
  Stop,
  Tune,
} from '@mui/icons-material';
import {
  buildLiveOverlayUrl,
  loadLiveDesign,
} from './CompanionLiveOverlay';

export default function LuckyStatsLivePlay({
  state,
  onRefresh,
  onOpenOverlays,
}: {
  state: any;
  onRefresh: () => Promise<void>;
  onOpenOverlays: () => void;
}) {
  const [folder, setFolder] = useState('');
  const [recordingDisabled, setRecordingDisabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'' | 'win-chance' | 'advantage'>('');

  useEffect(() => {
    if (folder) return;
    let active = true;
    window.electron
      .luckyDiscover()
      .then((found) => {
        if (!active) return;
        if (found.folder) setFolder(found.folder);
        setRecordingDisabled(!found.recordingEnabled);
      })
      .catch(() => {
        if (active)
          setError('Could not find your game-data folder. Choose it below.');
      });
    return () => {
      active = false;
    };
  }, [folder]);

  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update live play.');
    } finally {
      setBusy(false);
    }
  };

  const running = Boolean(state?.running);
  const players: string[] = state?.players || [];
  const inMatch = running && players.length > 0;

  return (
    <Box
      data-companion-live-play
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        px: 3,
        py: 3,
      }}
    >
      <Stack spacing={2.5} sx={{ maxWidth: 740, mx: 'auto' }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={2}
        >
          <Box>
            <Typography component="h1" variant="h5">
              Live play
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              Real-time game win chance and positional advantage for Unranked and Direct Connect.
            </Typography>
          </Box>
          <Chip
            size="small"
            label={
              inMatch ? 'Live match' : running ? 'Waiting for game' : 'Stopped'
            }
            sx={{
              bgcolor: inMatch
                ? 'rgba(52,211,153,0.16)'
                : running
                ? 'rgba(125,211,252,0.14)'
                : 'rgba(255,255,255,0.06)',
              color: inMatch
                ? '#6ee7b7'
                : running
                ? '#7dd3fc'
                : 'text.secondary',
              border: '1px solid',
              borderColor: inMatch
                ? 'rgba(52,211,153,0.35)'
                : running
                ? 'rgba(125,211,252,0.3)'
                : 'rgba(255,255,255,0.08)',
            }}
          />
        </Stack>

        {recordingDisabled && (
          <Alert severity="warning">
            Enable game-data recording in Launcher settings before playing.
          </Alert>
        )}

        {(error || state?.error) && (
          <Alert severity="error">{error || state.error}</Alert>
        )}

        <Paper
          variant="outlined"
          sx={{
            p: 3,
            borderRadius: '16px',
            background: running
              ? 'linear-gradient(135deg, rgba(52,211,153,0.08), rgba(15,17,23,1) 55%)'
              : '#0f1117',
            borderColor: running
              ? 'rgba(52,211,153,0.28)'
              : 'rgba(255,255,255,0.08)',
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2.5}
            alignItems={{ xs: 'stretch', sm: 'center' }}
            justifyContent="space-between"
          >
            <Stack spacing={0.75} sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: running ? '#34d399' : '#5b6175',
                    animation: running
                      ? 'luckyPulse 1.8s ease-in-out infinite'
                      : 'none',
                  }}
                />
                <Typography
                  variant="subtitle2"
                  color={running ? 'primary.main' : 'text.secondary'}
                  sx={{ textTransform: 'uppercase', letterSpacing: '.08em' }}
                >
                  {inMatch
                    ? 'Match active'
                    : running
                    ? 'Listening'
                    : 'Not running'}
                </Typography>
              </Stack>
              <Typography
                role="status"
                variant="h6"
                sx={{ overflowWrap: 'anywhere' }}
              >
                {running
                  ? inMatch
                    ? players.join(' vs ')
                    : 'Waiting for your next game'
                  : 'Stopped'}
              </Typography>
            </Stack>

            <Button
              variant={running ? 'outlined' : 'contained'}
              color={running ? 'error' : 'primary'}
              size="large"
              disabled={busy || (!running && !folder)}
              startIcon={running ? <Stop /> : <PlayArrow />}
              onClick={() =>
                action(() =>
                  running
                    ? window.electron.luckyLiveStop()
                    : window.electron.luckyLiveStart(folder),
                )
              }
              sx={{ minWidth: 168, flexShrink: 0, transition: 'none' }}
            >
              {busy
                ? 'Working…'
                : running
                ? 'Stop live play'
                : 'Start live play'}
            </Button>
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px' }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            alignItems={{ xs: 'stretch', sm: 'center' }}
            justifyContent="space-between"
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="subtitle2" color="text.secondary">
                Game-data folder
              </Typography>
              <Tooltip title={folder || ''}>
                <Typography
                  variant="body2"
                  sx={{
                    mt: 0.5,
                    fontFamily: folder ? 'ui-monospace, monospace' : 'inherit',
                    color: folder ? 'text.primary' : 'text.secondary',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {folder || 'Choose where Dolphin saves game data'}
                </Typography>
              </Tooltip>
            </Box>
            <Button
              variant="outlined"
              startIcon={<FolderOpen fontSize="small" />}
              disabled={busy || running}
              onClick={() =>
                action(async () => {
                  const next = await window.electron.luckyLiveFolder();
                  if (next) setFolder(next);
                })
              }
              sx={{ flexShrink: 0 }}
            >
              Choose game-data folder
            </Button>
          </Stack>
        </Paper>

        {state?.overlayUrl && (
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px' }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              alignItems={{ xs: 'stretch', sm: 'center' }}
              justifyContent="space-between"
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1">OBS overlays</Typography>
              </Box>
              <Stack
                direction="row"
                spacing={1}
                flexShrink={0}
                flexWrap="wrap"
                useFlexGap
              >
                <Button
                  variant="contained"
                  size="small"
                  startIcon={
                    copied === 'win-chance' ? (
                      <Check fontSize="small" />
                    ) : (
                      <ContentCopy fontSize="small" />
                    )
                  }
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      const target = buildLiveOverlayUrl(
                        state.overlayUrl,
                        'win-chance',
                        loadLiveDesign(),
                      );
                      await window.electron.copyToClipboard(target);
                      setCopied('win-chance');
                      setTimeout(() => setCopied(''), 2500);
                    })
                  }
                >
                  {copied === 'win-chance' ? 'Copied' : 'Win chance URL'}
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    copied === 'advantage' ? (
                      <Check fontSize="small" />
                    ) : (
                      <ContentCopy fontSize="small" />
                    )
                  }
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      const target = buildLiveOverlayUrl(
                        state.overlayUrl,
                        'advantage',
                        loadLiveDesign(),
                      );
                      await window.electron.copyToClipboard(target);
                      setCopied('advantage');
                      setTimeout(() => setCopied(''), 2500);
                    })
                  }
                >
                  {copied === 'advantage' ? 'Copied' : 'Advantage meter URL'}
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<Tune fontSize="small" />}
                  onClick={onOpenOverlays}
                >
                  Customize
                </Button>
              </Stack>
            </Stack>
          </Paper>
        )}
      </Stack>
    </Box>
  );
}
