import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Check,
  Code,
  ContentCopy,
  DeleteOutline,
  OpenInNew,
  Save,
} from '@mui/icons-material';
import CompanionLiveOverlay from './CompanionLiveOverlay';
import {
  createOverlayDesign,
  readOverlayDesign,
  DEFAULT_OVERLAY_DESIGN,
  OVERLAY_STATS,
  OverlayDesignOptions,
} from '../common/overlayDesign';

function OverlayPreview({
  document,
  width,
  height,
}: {
  document: string;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setScale(Math.min(1, node.clientWidth / width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [width]);

  return (
    <Box
      ref={ref}
      sx={{
        width: '100%',
        minWidth: 0,
        height: height * scale,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <Box
        component="iframe"
        title="Overlay preview"
        sandbox=""
        srcDoc={document}
        sx={{
          display: 'block',
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height,
          border: 0,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          background: 'transparent',
          colorScheme: 'dark',
        }}
      />
    </Box>
  );
}

export default function CompanionOverlays({
  active,
  connected,
  context: selectedContext,
  capture,
  initialSubTab = 'live',
  initialLiveSource,
}: {
  active: boolean;
  connected: boolean;
  context: any;
  capture: any;
  initialSubTab?: 'live' | 'profiles';
  initialLiveSource?: 'stream' | 'personal';
}) {
  const context = capture?.running
    ? capture.session?.config?.context
    : selectedContext;

  const [tab, setTab] = useState<'live' | 'profiles'>(initialSubTab);
  const [dirty, setDirty] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [snapshot, setSnapshot] = useState<any>({ templates: [] });
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState('new');
  const [options, setOptions] = useState<OverlayDesignOptions>(
    DEFAULT_OVERLAY_DESIGN,
  );
  const [draft, setDraft] = useState(
    createOverlayDesign(DEFAULT_OVERLAY_DESIGN),
  );
  const [document, setDocument] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [sample, setSample] = useState(true);
  const [copied, setCopied] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const lastContext = useRef('');
  const contextKey = JSON.stringify(context);

  useEffect(() => {
    setTab(initialSubTab);
  }, [initialSubTab]);

  const busyAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update overlays.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!connected) {
      setSnapshot({ templates: [] });
      setLoaded(false);
      setSelected('new');
      setDirty(true);
      setDocument('');
      lastContext.current = '';
      return;
    }
    if (!active && !loaded) return;
    if (loaded) return;
    let alive = true;
    setBusy(true);
    setError('');
    window.electron
      .luckyOverlayLoad()
      .then((value) => {
        if (alive) {
          setSnapshot(value);
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [active, connected, loaded]);

  const sync = async () => {
    if (!context) return;
    const value = await window.electron.luckyOverlayAction({
      action: 'sync',
      context: {
        ...context,
        bestOf: 3,
        players: context.players.map((p: any, i: number) => ({
          ...p,
          port: i + 1,
        })),
      },
    });
    setSnapshot(value);
    lastContext.current = contextKey;
  };

  useEffect(() => {
    if (!connected || !snapshot.session || lastContext.current === contextKey)
      return;
    const timer = setTimeout(
      () =>
        void busyAction(async () => {
          if (context) await sync();
          else {
            setSnapshot(
              await window.electron.luckyOverlayAction({ action: 'clear' }),
            );
            lastContext.current = contextKey;
          }
        }),
      300,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, contextKey, snapshot.session?.id]);

  useEffect(() => {
    if (!active || tab !== 'profiles' || !connected) return;
    let alive = true;
    setPreviewBusy(true);
    setPreviewError('');
    const timer = setTimeout(() => {
      window.electron
        .luckyOverlayAction({ action: 'preview', design: draft })
        .then((value) => {
          if (alive) {
            setDocument(value.document);
            setSample(value.sampleData);
          }
        })
        .catch((e) => {
          if (alive) setPreviewError(e.message);
        })
        .finally(() => {
          if (alive) setPreviewBusy(false);
        });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, tab, connected, draft, snapshot.session?.updatedAt]);

  const choose = (id: string) => {
    setSelected(id);
    setDirty(id === 'new');
    setCopied(false);
    setAdvanced(false);
    if (id === 'new') {
      setOptions(DEFAULT_OVERLAY_DESIGN);
      setDraft(createOverlayDesign(DEFAULT_OVERLAY_DESIGN));
    } else {
      const template = snapshot.templates.find((t: any) => t.id === id);
      if (template) {
        setDraft({ ...template });
        const settings = readOverlayDesign(template.css);
        if (settings) setOptions(settings);
      }
    }
  };

  const updateOptions = (patch: Partial<OverlayDesignOptions>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    setDirty(true);
    setCopied(false);
    const generated = createOverlayDesign(next);
    setDraft({
      ...generated,
      name:
        patch.preset &&
        ['Player card', 'Matchup', 'Stat badge', 'Head to head'].includes(
          draft.name,
        )
          ? generated.name
          : draft.name,
    });
  };

  const url =
    selected !== 'new' && snapshot.session
      ? `https://luckystats.gg/stream/overlay/custom/${selected}?session=${snapshot.session.id}&key=${snapshot.session.overlayKey}`
      : '';

  if (!active) return null;

  return (
    <Box
      data-companion-overlays
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        px: 3,
        pt: 2,
        pb: 2.5,
        gap: 2,
        overflow: 'hidden',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        sx={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          aria-label="Overlay type"
        >
          <Tab value="live" label="Live analytics" />
          <Tab value="profiles" label="Player graphics" />
        </Tabs>

        {tab === 'profiles' && (
          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            sx={{ pb: 0.75 }}
          >
            <Typography
              variant="body2"
              color={context ? 'text.primary' : 'text.secondary'}
              noWrap
            >
              {context
                ? context.players.map((p: any) => p.name).join(' vs ')
                : 'No bracket set selected'}
            </Typography>
            <Button
              variant="outlined"
              size="small"
              disabled={busy || !context}
              onClick={() => void busyAction(sync)}
            >
              {busy ? (
                <CircularProgress size={16} />
              ) : snapshot.session ? (
                'Refresh players'
              ) : (
                'Use selected set'
              )}
            </Button>
          </Stack>
        )}
      </Stack>

      {tab === 'live' ? (
        <CompanionLiveOverlay initialSource={initialLiveSource} />
      ) : (
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '290px minmax(0, 1fr)' },
            gap: 2.5,
            overflow: 'hidden',
          }}
        >
          {/* Left design controls */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '14px',
              minHeight: 0,
              overflowY: 'auto',
            }}
          >
            <Stack spacing={2}>
              <TextField
                select
                label="Design"
                value={selected}
                disabled={busy}
                onChange={(e) => choose(e.target.value)}
              >
                <MenuItem value="new">New design</MenuItem>
                {(snapshot.templates || [])
                  .filter((t: any) => !t.deletedAt)
                  .map((t: any) => (
                    <MenuItem key={t.id} value={t.id}>
                      {t.name}
                    </MenuItem>
                  ))}
              </TextField>
              <TextField
                select
                label="Style"
                value={options.preset}
                onChange={(e) =>
                  updateOptions({
                    preset: e.target.value as OverlayDesignOptions['preset'],
                  })
                }
              >
                <MenuItem value="player">Player card</MenuItem>
                <MenuItem value="matchup">Matchup</MenuItem>
                <MenuItem value="badge">Stat badge</MenuItem>
                <MenuItem value="head-to-head">Head to head</MenuItem>
              </TextField>
              {['player', 'badge'].includes(options.preset) && (
                <TextField
                  select
                  label="Player"
                  value={options.side}
                  onChange={(e) =>
                    updateOptions({
                      side: e.target.value as 'left' | 'right',
                    })
                  }
                >
                  <MenuItem value="left">Left player</MenuItem>
                  <MenuItem value="right">Right player</MenuItem>
                </TextField>
              )}
              <Stack direction="row" spacing={1}>
                {[
                  { name: 'Emerald', accent: '#34d399', background: '#0b1118' },
                  { name: 'Gold', accent: '#f4c56a', background: '#17130c' },
                  { name: 'Violet', accent: '#b2a0ff', background: '#141122' },
                ].map((theme) => (
                  <Button
                    key={theme.name}
                    size="small"
                    variant="outlined"
                    sx={{
                      flex: 1,
                      color: theme.accent,
                      borderColor: `${theme.accent}55`,
                    }}
                    onClick={() => updateOptions(theme)}
                  >
                    {theme.name}
                  </Button>
                ))}
              </Stack>
              <Stack direction="row" spacing={1.5}>
                <TextField
                  label="Accent"
                  type="color"
                  value={options.accent}
                  onChange={(e) => updateOptions({ accent: e.target.value })}
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  label="Background"
                  type="color"
                  value={options.background}
                  onChange={(e) =>
                    updateOptions({ background: e.target.value })
                  }
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
              </Stack>
              <Stack direction="row" spacing={1.5}>
                <TextField
                  select
                  fullWidth
                  label="Opacity"
                  value={options.opacity}
                  onChange={(e) =>
                    updateOptions({ opacity: Number(e.target.value) })
                  }
                >
                  {[0, 50, 75, 94, 100].map((n) => (
                    <MenuItem key={n} value={n}>
                      {n}%
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  fullWidth
                  label="Corners"
                  value={options.radius}
                  onChange={(e) =>
                    updateOptions({ radius: Number(e.target.value) })
                  }
                >
                  <MenuItem value={0}>Square</MenuItem>
                  <MenuItem value={12}>Soft</MenuItem>
                  <MenuItem value={20}>Rounded</MenuItem>
                </TextField>
              </Stack>
              {options.preset === 'badge' && (
                <TextField
                  select
                  label="Stat"
                  value={options.stats[0] || 'elo'}
                  onChange={(e) => updateOptions({ stats: [e.target.value] })}
                >
                  {OVERLAY_STATS.map((s) => (
                    <MenuItem key={s.field} value={s.field}>
                      {s.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              {!['head-to-head', 'badge'].includes(options.preset) && (
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={650}
                  >
                    Stats (up to 4)
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                    {OVERLAY_STATS.map((s) => (
                      <FormControlLabel
                        key={s.field}
                        sx={{ m: 0 }}
                        control={
                          <Checkbox
                            size="small"
                            checked={options.stats.includes(s.field)}
                            disabled={
                              !options.stats.includes(s.field) &&
                              options.stats.length >= 4
                            }
                            onChange={(_, checked) =>
                              updateOptions({
                                stats: checked
                                  ? [...options.stats, s.field]
                                  : options.stats.filter((f) => f !== s.field),
                              })
                            }
                          />
                        }
                        label={
                          <Typography variant="caption">{s.label}</Typography>
                        }
                      />
                    ))}
                  </Box>
                </Box>
              )}
            </Stack>
          </Paper>

          {/* Right preview & actions */}
          <Stack
            spacing={2}
            sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto' }}
          >
            {error && (
              <Alert
                severity="error"
                action={
                  <Button
                    size="small"
                    onClick={() =>
                      void busyAction(async () => {
                        setSnapshot(await window.electron.luckyOverlayLoad());
                        setLoaded(true);
                      })
                    }
                  >
                    Retry
                  </Button>
                }
              >
                {error}
              </Alert>
            )}
            {snapshot.unmatched?.length > 0 && (
              <Alert severity="info">
                Some players could not be matched. Their profile overlays stay
                empty.
              </Alert>
            )}

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px' }}>
              <Stack spacing={2}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Typography variant="caption" color="text.secondary">
                    {sample ? 'Sample data' : 'Selected players'} ·{' '}
                    {draft.width} × {draft.height}
                  </Typography>
                  {previewBusy && (
                    <CircularProgress size={16} aria-label="Updating preview" />
                  )}
                </Stack>

                <Box
                  sx={{
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    p: 2,
                    minWidth: 0,
                    backgroundColor: '#10151f',
                    backgroundImage:
                      'linear-gradient(45deg,#ffffff06 25%,transparent 25%),linear-gradient(-45deg,#ffffff06 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ffffff06 75%),linear-gradient(-45deg,transparent 75%,#ffffff06 75%)',
                    backgroundSize: '24px 24px',
                    backgroundPosition: '0 0,0 12px,12px -12px,-12px 0',
                    overflowX: 'auto',
                  }}
                >
                  {previewError ? (
                    <Alert severity="error">{previewError}</Alert>
                  ) : document ? (
                    <OverlayPreview
                      document={document}
                      width={draft.width}
                      height={draft.height}
                    />
                  ) : (
                    <Box
                      sx={{
                        height: 200,
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <CircularProgress size={24} aria-label="Loading preview" />
                    </Box>
                  )}
                </Box>

                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                >
                  <TextField
                    label="Design name"
                    value={draft.name}
                    fullWidth
                    inputProps={{ maxLength: 80 }}
                    onChange={(e) => {
                      setDraft({ ...draft, name: e.target.value });
                      setDirty(true);
                      setCopied(false);
                    }}
                  />
                  <Stack direction="row" spacing={1} flexShrink={0}>
                    <Button
                      variant="contained"
                      startIcon={<Save fontSize="small" />}
                      disabled={busy || !draft.name.trim() || !dirty}
                      onClick={() =>
                        void busyAction(async () => {
                          const value =
                            await window.electron.luckyOverlayAction({
                              action: 'save',
                              ...(selected === 'new' ? {} : { id: selected }),
                              design: draft,
                            });
                          setSnapshot(value);
                          const saved = value.templates[0];
                          setSelected(saved.id);
                          setDirty(false);
                          setCopied(false);
                        })
                      }
                    >
                      Save design
                    </Button>
                    <Button
                      variant="outlined"
                      startIcon={
                        copied ? (
                          <Check fontSize="small" />
                        ) : (
                          <ContentCopy fontSize="small" />
                        )
                      }
                      disabled={busy || !url || dirty}
                      onClick={() =>
                        void busyAction(async () => {
                          await window.electron.copyToClipboard(url);
                          setCopied(true);
                        })
                      }
                    >
                      {copied ? 'Copied' : 'Copy OBS link'}
                    </Button>
                    <Button
                      variant="outlined"
                      startIcon={<OpenInNew fontSize="small" />}
                      disabled={busy || !url || dirty}
                      onClick={() =>
                        void busyAction(() =>
                          window.electron.luckyOverlayOpen(url),
                        )
                      }
                    >
                      Open
                    </Button>
                    {selected !== 'new' && (
                      <Button
                        color="error"
                        variant="outlined"
                        startIcon={<DeleteOutline fontSize="small" />}
                        disabled={busy}
                        onClick={() =>
                          void busyAction(async () => {
                            setSnapshot(
                              await window.electron.luckyOverlayAction({
                                action: 'delete',
                                id: selected,
                              }),
                            );
                            choose('new');
                          })
                        }
                      >
                        Delete
                      </Button>
                    )}
                  </Stack>
                </Stack>

                <Box>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<Code fontSize="small" />}
                    onClick={() => setAdvanced(!advanced)}
                  >
                    {advanced ? 'Hide HTML and CSS' : 'Edit HTML and CSS'}
                  </Button>
                </Box>

                {advanced && (
                  <Stack spacing={1.5}>
                    <TextField
                      label="HTML"
                      multiline
                      minRows={4}
                      maxRows={10}
                      value={draft.html}
                      onChange={(e) => {
                        setDraft({ ...draft, html: e.target.value });
                        setDirty(true);
                      }}
                      inputProps={{
                        style: { fontFamily: 'monospace', fontSize: 12.5 },
                      }}
                    />
                    <TextField
                      label="CSS"
                      multiline
                      minRows={4}
                      maxRows={10}
                      value={draft.css}
                      onChange={(e) => {
                        setDraft({ ...draft, css: e.target.value });
                        setDirty(true);
                      }}
                      inputProps={{
                        style: { fontFamily: 'monospace', fontSize: 12.5 },
                      }}
                    />
                  </Stack>
                )}
              </Stack>
            </Paper>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
