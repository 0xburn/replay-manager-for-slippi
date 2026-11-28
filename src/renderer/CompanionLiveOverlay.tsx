import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Check, ContentCopy, OpenInNew } from '@mui/icons-material';

export default function CompanionLiveOverlay({
  initialSource,
}: {
  initialSource?: 'stream' | 'personal';
}) {
  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('companion-live-design') || '{}');
    } catch {
      return {};
    }
  }, []);
  const [sources, setSources] = useState<any>({});
  const [source, setSource] = useState(
    initialSource ?? saved.source ?? 'personal',
  );
  const [layout, setLayout] = useState(saved.layout ?? 'full');
  const [accent, setAccent] = useState(saved.accent ?? '#34d399');
  const [left, setLeft] = useState(saved.left ?? '#79b6ff');
  const [right, setRight] = useState(saved.right ?? '#ed7181');
  const [background, setBackground] = useState(saved.background ?? '#0b1118');
  const [opacity, setOpacity] = useState(saved.opacity ?? 94);
  const [radius, setRadius] = useState(saved.radius ?? 20);
  const [delay, setDelay] = useState(saved.delay ?? '0');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialSource) setSource(initialSource);
  }, [initialSource]);

  useEffect(() => {
    let active = true;
    window.electron
      .luckyOverlaySources()
      .then((v) => {
        if (active) setSources(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const delayValid =
    delay.trim() !== '' &&
    Number.isFinite(Number(delay)) &&
    Number(delay) >= 0 &&
    Number(delay) <= 30;

  let url = '';
  if (sources[source]) {
    const value = new URL(sources[source]);
    value.search = new URLSearchParams({
      layout,
      accent,
      left,
      right,
      background,
      opacity: String(opacity),
      radius: String(radius),
      delayMs: String(delayValid ? Number(delay) * 1000 : 0),
    }).toString();
    url = value.toString();
  }

  useEffect(() => setCopied(false), [url]);
  useEffect(() => {
    localStorage.setItem(
      'companion-live-design',
      JSON.stringify({
        source,
        layout,
        accent,
        left,
        right,
        background,
        opacity,
        radius,
        delay,
      }),
    );
  }, [source, layout, accent, left, right, background, opacity, radius, delay]);

  return (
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
      {/* Controls rail */}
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
            label="Source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <MenuItem value="personal">Live play</MenuItem>
            <MenuItem value="stream">Tournament stream setup</MenuItem>
          </TextField>
          <TextField
            select
            label="Layout"
            value={layout}
            onChange={(e) => setLayout(e.target.value)}
          >
            {[
              ['full', 'Win chance and advantage'],
              ['win-chance', 'Win chance'],
              ['advantage', 'Advantage meter'],
              ['compact', 'Compact'],
            ].map(([id, name]) => (
              <MenuItem key={id} value={id}>
                {name}
              </MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1}>
            {[
              ['Emerald', '#34d399', '#0b1118'],
              ['Gold', '#f4c56a', '#17130c'],
              ['Violet', '#b2a0ff', '#141122'],
            ].map(([name, a, b]) => (
              <Button
                key={name}
                variant="outlined"
                size="small"
                onClick={() => {
                  setAccent(a);
                  setBackground(b);
                }}
                sx={{ flex: 1, color: a, borderColor: `${a}55` }}
              >
                {name}
              </Button>
            ))}
          </Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            {[
              ['Accent', accent, setAccent],
              ['Background', background, setBackground],
              ['Left player', left, setLeft],
              ['Right player', right, setRight],
            ].map(([label, value, setter]) => (
              <TextField
                key={label as string}
                label={label as string}
                type="color"
                value={value}
                onChange={(e) =>
                  (setter as (v: string) => void)(e.target.value)
                }
                InputLabelProps={{ shrink: true }}
              />
            ))}
          </Box>
          <Stack direction="row" spacing={1.5}>
            <TextField
              select
              fullWidth
              label="Opacity"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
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
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            >
              <MenuItem value={0}>Square</MenuItem>
              <MenuItem value={12}>Soft</MenuItem>
              <MenuItem value={20}>Rounded</MenuItem>
            </TextField>
          </Stack>
          <TextField
            label="Video delay (seconds)"
            value={delay}
            onChange={(e) => setDelay(e.target.value)}
            type="number"
            inputProps={{ min: 0, max: 30, step: 0.1 }}
            error={!delayValid}
            helperText={
              !delayValid ? 'Enter a delay from 0 to 30 seconds.' : undefined
            }
          />
        </Stack>
      </Paper>

      {/* Live Preview Stage */}
      <Stack spacing={2} sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto' }}>
        {(error || sources.error) && (
          <Alert severity="error">{error || sources.error}</Alert>
        )}
        <Paper
          variant="outlined"
          sx={{
            p: 2.5,
            borderRadius: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
          >
            <Typography variant="subtitle2" color="text.secondary">
              OBS Browser Source · 850 × 250
            </Typography>
            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                size="small"
                startIcon={
                  copied ? (
                    <Check fontSize="small" />
                  ) : (
                    <ContentCopy fontSize="small" />
                  )
                }
                disabled={!url || !delayValid}
                onClick={() =>
                  void window.electron
                    .copyToClipboard(url)
                    .then(() => setCopied(true))
                    .catch(() => setError('Could not copy the overlay link.'))
                }
              >
                {copied ? 'Copied' : 'Copy OBS link'}
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<OpenInNew fontSize="small" />}
                disabled={!url || !delayValid}
                onClick={() =>
                  void window.electron
                    .luckyOverlayOpen(url)
                    .catch((e) => setError(e.message))
                }
              >
                Open overlay
              </Button>
            </Stack>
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
            }}
          >
            {url ? (
              <Box
                component="iframe"
                title="Live overlay preview"
                src={url}
                sandbox="allow-scripts allow-same-origin"
                sx={{
                  width: '100%',
                  height: 290,
                  border: 0,
                  display: 'block',
                  background: 'transparent',
                }}
              />
            ) : (
              <Typography color="text.secondary">Loading overlay…</Typography>
            )}
          </Box>
        </Paper>
      </Stack>
    </Box>
  );
}
