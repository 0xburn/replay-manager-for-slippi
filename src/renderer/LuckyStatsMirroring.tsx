import type { LocalSetup } from '../main/luckyStats/discovery';
import { ReactNode, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Check,
  CloudUpload,
  ContentCopy,
  FolderOpen,
  PlayArrow,
  Refresh,
  Stop,
  SwapHoriz,
  Tune,
} from '@mui/icons-material';

export default function LuckyStatsMirroring({
  snapshot,
  onRefresh,
  onOpenOverlays,
  context,
  archive,
  folder,
  chooseFolder,
  bracketPanel,
}: {
  snapshot: any;
  onRefresh: () => Promise<void>;
  onOpenOverlays: () => void;
  context: any;
  archive: any;
  folder: string;
  chooseFolder: () => Promise<void>;
  bracketPanel: ReactNode;
}) {
  const [live, setLive] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('53741');
  const [ports, setPorts] = useState([1, 2]);
  const [bestOf, setBestOf] = useState(3);
  const [setups, setSetups] = useState<LocalSetup[]>([]);
  const [detectedFolder, setDetectedFolder] = useState('');

  const captureFolder = detectedFolder || folder;
  useEffect(() => setDetectedFolder(''), [folder]);

  const selectSetup = (setup: LocalSetup) => {
    setHost(setup.host);
    setPort(String(setup.port));
    if (setup.folder) setDetectedFolder(setup.folder);
  };

  const discover = async () => {
    const found = await window.electron.luckyDiscover();
    setSetups(found.setups);
    if (found.setups.length === 1) selectSetup(found.setups[0]);
    if (!found.setups.length && live)
      setError(
        'No local mirror found. Start mirroring in Launcher and enable Console Relay, then try again.',
      );
  };

  useEffect(() => {
    if (!snapshot?.running) {
      discover().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const action = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update setup.');
    } finally {
      setBusy(false);
    }
  };

  const running = Boolean(snapshot?.running);
  const activeSession =
    snapshot?.session && !snapshot.session.submitted ? snapshot.session : null;
  const changed =
    running &&
    context &&
    snapshot.session?.config?.context?.setId !== context?.setId;
  const displayPlayers = activeSession
    ? activeSession.config.context.players
    : context?.players || [];
  const p1Name = displayPlayers[0]?.name || 'Player 1';
  const p2Name = displayPlayers[1]?.name || 'Player 2';
  const files: any[] = activeSession?.files || [];
  const pendingReviewCount = files.filter((f) => f.accepted === null).length;

  return (
    <Box
      data-companion-stream
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 330px',
        gap: 2,
        p: 2,
        overflow: 'hidden',
      }}
    >
      <Box sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto', pr: 0.5 }}>
        <Stack spacing={2} sx={{ maxWidth: 780, mx: 'auto' }}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            spacing={2}
          >
            <Box>
              <Typography component="h1" variant="h5">
                Stream setup
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                Capture console games automatically and stream live analytics.
              </Typography>
            </Box>
            <Chip
              size="small"
              label={
                running
                  ? 'Capturing'
                  : activeSession
                  ? 'Paused'
                  : context
                  ? 'Ready'
                  : 'Select a set'
              }
              sx={{
                bgcolor: running
                  ? 'rgba(52,211,153,0.16)'
                  : activeSession
                  ? 'rgba(251,191,36,0.14)'
                  : 'rgba(255,255,255,0.06)',
                color: running
                  ? '#6ee7b7'
                  : activeSession
                  ? '#fbbf24'
                  : 'text.secondary',
                border: '1px solid',
                borderColor: running
                  ? 'rgba(52,211,153,0.35)'
                  : activeSession
                  ? 'rgba(251,191,36,0.35)'
                  : 'rgba(255,255,255,0.08)',
              }}
            />
          </Stack>

          {(error || snapshot?.error) && (
            <Alert severity="error">{error || snapshot.error}</Alert>
          )}

          {changed && (
            <Alert severity="info">
              The active set is still capturing. Finish or stop it before
              starting {context.players.map((p: any) => p.name).join(' vs ')}.
            </Alert>
          )}

          {/* Active / Selected Set Hero */}
          <Paper
            variant="outlined"
            sx={{
              p: 2.5,
              borderRadius: '16px',
              background: running
                ? 'linear-gradient(135deg, rgba(52,211,153,0.08), rgba(15,17,23,1) 55%)'
                : '#0f1117',
              borderColor: running
                ? 'rgba(52,211,153,0.28)'
                : 'rgba(255,255,255,0.08)',
            }}
          >
            <Stack spacing={2}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={2}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ textTransform: 'uppercase', letterSpacing: '.08em' }}
                  >
                    {activeSession
                      ? running
                        ? 'Capturing set'
                        : 'Paused set'
                      : 'Selected bracket set'}
                  </Typography>
                  <Typography
                    variant="h6"
                    sx={{
                      mt: 0.25,
                      overflowWrap: 'anywhere',
                      color:
                        displayPlayers.length > 0
                          ? 'text.primary'
                          : 'text.secondary',
                    }}
                  >
                    {displayPlayers.length > 0
                      ? `${p1Name} vs ${p2Name}`
                      : 'Choose a singles set on the right'}
                  </Typography>
                </Box>

                {snapshot?.overlayUrl && (
                  <Stack direction="row" spacing={1} flexShrink={0}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={
                        copied ? (
                          <Check fontSize="small" />
                        ) : (
                          <ContentCopy fontSize="small" />
                        )
                      }
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          await window.electron.copyToClipboard(
                            snapshot.overlayUrl,
                          );
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2500);
                        })
                      }
                    >
                      {copied ? 'Copied' : 'OBS URL'}
                    </Button>
                    <Tooltip title="Customize live overlay">
                      <IconButton size="small" onClick={onOpenOverlays}>
                        <Tune fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                )}
              </Stack>

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {!running && !activeSession && (
                  <Button
                    variant="contained"
                    startIcon={<PlayArrow />}
                    disabled={busy || !context || !captureFolder}
                    onClick={() =>
                      action(async () => {
                        if (
                          !/^\d+$/.test(port) ||
                          Number(port) < 1 ||
                          Number(port) > 65535
                        )
                          throw new Error('Enter a port from 1 to 65535.');
                        if (ports[0] === ports[1])
                          throw new Error('Assign different controller ports.');
                        await window.electron.luckyMirrorStart({
                          live,
                          host,
                          port: Number(port),
                          folder: captureFolder,
                          archive: { ...archive, bestOf },
                          context: {
                            ...context,
                            bestOf,
                            players: context.players.map(
                              (p: any, i: number) => ({
                                ...p,
                                port: ports[i],
                              }),
                            ),
                          },
                        });
                      })
                    }
                  >
                    {busy ? 'Working…' : 'Start selected set'}
                  </Button>
                )}
                {running && (
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<Stop />}
                    disabled={busy}
                    onClick={() =>
                      action(() => window.electron.luckyMirrorStop())
                    }
                  >
                    Stop
                  </Button>
                )}
                {!running && activeSession && (
                  <Button
                    variant="contained"
                    startIcon={<PlayArrow />}
                    disabled={busy}
                    onClick={() =>
                      action(() => window.electron.luckyMirrorResume())
                    }
                  >
                    Resume captured set
                  </Button>
                )}
                {activeSession && (
                  <Button
                    variant="outlined"
                    startIcon={<CloudUpload fontSize="small" />}
                    disabled={busy || pendingReviewCount > 0}
                    onClick={() =>
                      action(() => window.electron.luckyMirrorFinish())
                    }
                  >
                    Upload captured set
                  </Button>
                )}
              </Stack>
            </Stack>
          </Paper>

          {/* Captured Games */}
          {files.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px' }}>
              <Stack spacing={1.5}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Typography variant="subtitle1">
                    Captured games ({files.length})
                  </Typography>
                  {pendingReviewCount > 0 && (
                    <Chip
                      size="small"
                      color="warning"
                      variant="outlined"
                      label={`${pendingReviewCount} to review`}
                    />
                  )}
                </Stack>
                <Divider />
                {files.map((f: any, i: number) => (
                  <Stack
                    key={f.file}
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    justifyContent="space-between"
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: '10px',
                      bgcolor: '#0a0c12',
                      border: '1px solid',
                      borderColor:
                        f.accepted === null
                          ? 'rgba(251,191,36,0.35)'
                          : 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ overflowWrap: 'anywhere', minWidth: 0 }}
                    >
                      {f.name}
                    </Typography>
                    {f.accepted === null ? (
                      <Stack direction="row" spacing={1} flexShrink={0}>
                        <Button
                          size="small"
                          variant="contained"
                          disabled={busy}
                          onClick={() =>
                            action(() =>
                              window.electron.luckyMirrorDecide(i, true),
                            )
                          }
                        >
                          Include
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={busy}
                          onClick={() =>
                            action(() =>
                              window.electron.luckyMirrorDecide(i, false),
                            )
                          }
                        >
                          Exclude
                        </Button>
                      </Stack>
                    ) : (
                      <Chip
                        size="small"
                        label={f.accepted ? 'Included' : 'Excluded'}
                        color={f.accepted ? 'success' : 'default'}
                        variant="outlined"
                      />
                    )}
                  </Stack>
                ))}
              </Stack>
            </Paper>
          )}

          {/* Setup Configuration */}
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px' }}>
            <Stack spacing={2.5}>
              {/* Ports & Best-of */}
              <Box>
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  sx={{ mb: 1.25 }}
                >
                  Match settings
                </Typography>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                >
                  <TextField
                    fullWidth
                    sx={{ minWidth: 0 }}
                    select
                    label={`${p1Name} port`}
                    value={ports[0]}
                    disabled={busy || running}
                    onChange={(e) => setPorts([Number(e.target.value), ports[1]])}
                  >
                    {[1, 2, 3, 4].map((p) => (
                      <MenuItem key={p} value={p}>
                        Port {p}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Tooltip title="Swap ports">
                    <span>
                      <IconButton
                        size="small"
                        disabled={busy || running}
                        onClick={() => setPorts([ports[1], ports[0]])}
                        aria-label="Swap controller ports"
                        sx={{
                          border: '1px solid rgba(255,255,255,0.12)',
                          alignSelf: 'center',
                        }}
                      >
                        <SwapHoriz fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <TextField
                    fullWidth
                    sx={{ minWidth: 0 }}
                    select
                    label={`${p2Name} port`}
                    value={ports[1]}
                    disabled={busy || running}
                    onChange={(e) => setPorts([ports[0], Number(e.target.value)])}
                  >
                    {[1, 2, 3, 4].map((p) => (
                      <MenuItem key={p} value={p}>
                        Port {p}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>

                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={1}
                  sx={{ mt: 1.5 }}
                  flexWrap="wrap"
                  useFlexGap
                >
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ mr: 0.5 }}
                  >
                    Best of
                  </Typography>
                  {[1, 3, 5, 7, 9].map((n) => (
                    <Button
                      key={n}
                      size="small"
                      variant={bestOf === n ? 'contained' : 'outlined'}
                      disabled={busy || running}
                      onClick={() => setBestOf(n)}
                      sx={{ minWidth: 44 }}
                    >
                      Bo{n}
                    </Button>
                  ))}
                </Stack>
              </Box>

              <Divider />

              {/* Console & Folder */}
              <Stack spacing={1.5}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Typography variant="subtitle2" color="text.secondary">
                    Console & folder
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<Refresh fontSize="small" />}
                    disabled={busy || running}
                    onClick={() => action(discover)}
                  >
                    Find local setups
                  </Button>
                </Stack>

                {setups.length > 0 && (
                  <TextField
                    select
                    label="Detected setup"
                    value={setups.findIndex(
                      (s) => String(s.port) === port && s.host === host,
                    )}
                    disabled={busy || running}
                    onChange={(e) => selectSetup(setups[Number(e.target.value)])}
                  >
                    <MenuItem value={-1} disabled>
                      Manual connection
                    </MenuItem>
                    {setups.map((s, i) => (
                      <MenuItem key={s.port} value={i}>
                        {s.name} ·{' '}
                        {s.reachable
                          ? 'Available'
                          : s.relayEnabled
                          ? 'Not running'
                          : 'Enable Console Relay in Launcher'}
                      </MenuItem>
                    ))}
                  </TextField>
                )}

                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                  justifyContent="space-between"
                  sx={{
                    px: 1.5,
                    py: 1.25,
                    borderRadius: '10px',
                    bgcolor: '#0a0c12',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Saved game-data folder
                    </Typography>
                    <Tooltip title={captureFolder || ''}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontFamily: captureFolder
                            ? 'ui-monospace, monospace'
                            : 'inherit',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: captureFolder
                            ? 'text.primary'
                            : 'text.secondary',
                        }}
                      >
                        {captureFolder || 'Choose Launcher target folder'}
                      </Typography>
                    </Tooltip>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<FolderOpen fontSize="small" />}
                    disabled={busy || running}
                    onClick={() =>
                      action(async () => {
                        await chooseFolder();
                      })
                    }
                    sx={{ flexShrink: 0 }}
                  >
                    Change
                  </Button>
                </Stack>

                <FormControlLabel
                  sx={{ ml: 0 }}
                  label="Stream live analytics via Console Relay"
                  control={
                    <Switch
                      checked={live}
                      disabled={busy || running}
                      onChange={(_, value) => setLive(value)}
                    />
                  }
                />

                {live && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField
                      fullWidth
                      sx={{ minWidth: 0 }}
                      label="Relay host"
                      value={host}
                      disabled={busy || running}
                      onChange={(e) => setHost(e.target.value)}
                    />
                    <TextField
                      fullWidth
                      sx={{ minWidth: 0 }}
                      label="Relay port"
                      value={port}
                      disabled={busy || running}
                      onChange={(e) => setPort(e.target.value)}
                      inputProps={{ inputMode: 'numeric' }}
                    />
                  </Stack>
                )}
              </Stack>
            </Stack>
          </Paper>
        </Stack>
      </Box>

      {/* Integrated Bracket Set Picker */}
      <Paper
        variant="outlined"
        sx={{
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '16px',
          overflow: 'hidden',
          bgcolor: '#0f1117',
        }}
      >
        {bracketPanel}
      </Paper>
    </Box>
  );
}
