import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Check, ContentCopy, OpenInNew } from '@mui/icons-material';

export const LIVE_DESIGN_STORAGE_KEY = 'companion-live-design-v6';

export type WidgetOrientation = 'horizontal' | 'vertical';

export type WidgetSize = {
  width: number;
  height: number;
  scale: number;
  orientation: WidgetOrientation;
};

export type LiveDesignState = {
  source: 'personal' | 'stream';
  accent: string;
  left: string;
  right: string;
  background: string;
  opacity: number;
  radius: number;
  delay: string;
  winRate: WidgetSize;
  advantage: WidgetSize;
};

export const DEFAULT_LIVE_DESIGN: LiveDesignState = {
  source: 'personal',
  accent: '#34d399',
  left: '#34d399',
  right: '#e2e8f0',
  background: '#0b1118',
  opacity: 0,
  radius: 6,
  delay: '0',
  winRate: { width: 440, height: 84, scale: 1, orientation: 'horizontal' },
  advantage: { width: 440, height: 78, scale: 1, orientation: 'horizontal' },
};

export function loadLiveDesign(): LiveDesignState {
  try {
    const raw = JSON.parse(
      localStorage.getItem(LIVE_DESIGN_STORAGE_KEY) || '{}',
    );
    return {
      ...DEFAULT_LIVE_DESIGN,
      ...raw,
      winRate: { ...DEFAULT_LIVE_DESIGN.winRate, ...(raw.winRate || {}) },
      advantage: { ...DEFAULT_LIVE_DESIGN.advantage, ...(raw.advantage || {}) },
    };
  } catch {
    return DEFAULT_LIVE_DESIGN;
  }
}

export function buildLiveOverlayUrl(
  baseUrl: string | undefined,
  layout: 'win-chance' | 'advantage',
  design: LiveDesignState,
): string {
  if (!baseUrl) return '';
  const size = layout === 'advantage' ? design.advantage : design.winRate;
  const delayNum = Number(design.delay);
  const delayValid =
    design.delay.trim() !== '' &&
    Number.isFinite(delayNum) &&
    delayNum >= 0 &&
    delayNum <= 30;
  const value = new URL(baseUrl);
  value.search = new URLSearchParams({
    layout,
    orientation: size.orientation || 'horizontal',
    accent: design.accent,
    left: design.left,
    right: design.right,
    background: design.background,
    opacity: String(design.opacity),
    radius: String(design.radius),
    scale: String(size.scale),
    delayMs: String(delayValid ? delayNum * 1000 : 0),
  }).toString();
  return value.toString();
}

const clampInt = (raw: string, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(min, Math.min(max, n)));
};

function ScaledLiveFrame({
  title,
  url,
  width,
  height,
}: {
  title: string;
  url: string;
  width: number;
  height: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = () => {
      if (node.clientWidth > 0) {
        const byWidth = node.clientWidth / width;
        const byHeight = 320 / height;
        setFitScale(Math.min(1, byWidth, byHeight));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <Box
      ref={containerRef}
      sx={{
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '12px',
        p: 2,
        minWidth: 0,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#10151f',
        backgroundImage:
          'linear-gradient(45deg,#ffffff08 25%,transparent 25%),linear-gradient(-45deg,#ffffff08 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ffffff08 75%),linear-gradient(-45deg,transparent 75%,#ffffff08 75%)',
        backgroundSize: '20px 20px',
        backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
      }}
    >
      {url ? (
        <Box
          sx={{
            width: width * fitScale,
            height: height * fitScale,
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '8px',
            outline: '1px dashed rgba(255,255,255,0.14)',
          }}
        >
          <Box
            component="iframe"
            title={title}
            src={url}
            sandbox="allow-scripts allow-same-origin"
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              width,
              height,
              border: 0,
              display: 'block',
              background: 'transparent',
              transform: `scale(${fitScale})`,
              transformOrigin: 'top left',
            }}
          />
        </Box>
      ) : (
        <Typography color="text.secondary">Loading overlay…</Typography>
      )}
    </Box>
  );
}

function ComponentCard({
  title,
  testId,
  iframeTitle,
  url,
  size,
  horizontalPresets,
  verticalPresets,
  disabled,
  copied,
  onCopy,
  onOpen,
  onSizeChange,
}: {
  title: string;
  testId: string;
  iframeTitle: string;
  url: string;
  size: WidgetSize;
  horizontalPresets: Array<{ label: string; width: number; height: number; scale: number }>;
  verticalPresets: Array<{ label: string; width: number; height: number; scale: number }>;
  disabled: boolean;
  copied: boolean;
  onCopy: () => void;
  onOpen: () => void;
  onSizeChange: (next: WidgetSize) => void;
}) {
  const isVertical = size.orientation === 'vertical';
  const presets = isVertical ? verticalPresets : horizontalPresets;
  const minW = isVertical ? 76 : 240;
  const maxW = isVertical ? 260 : 1400;
  const minH = isVertical ? 200 : 56;
  const maxH = isVertical ? 900 : 400;

  const toggleOrientation = (next: WidgetOrientation) => {
    if (next === size.orientation) return;
    const def = (next === 'vertical' ? verticalPresets : horizontalPresets)[1];
    onSizeChange({
      width: def.width,
      height: def.height,
      scale: def.scale,
      orientation: next,
    });
  };

  return (
    <Paper
      variant="outlined"
      data-live-component={testId}
      sx={{
        p: 2.25,
        borderRadius: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 1.75,
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1.5}
        flexWrap="wrap"
        useFlexGap
      >
        <Stack direction="row" alignItems="center" spacing={1}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Chip
            size="small"
            label={`${size.width} × ${size.height}`}
            sx={{
              fontFamily: 'ui-monospace, monospace',
              fontSize: 12,
              bgcolor: 'rgba(255,255,255,0.06)',
              color: 'text.secondary',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          />
        </Stack>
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
            disabled={disabled}
            onClick={onCopy}
          >
            {copied ? 'Copied' : 'Copy OBS link'}
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<OpenInNew fontSize="small" />}
            disabled={disabled}
            onClick={onOpen}
          >
            Open
          </Button>
        </Stack>
      </Stack>

      <Stack
        direction="row"
        spacing={1.25}
        alignItems="center"
        flexWrap="wrap"
        useFlexGap
      >
        <TextField
          select
          label="Orientation"
          size="small"
          value={size.orientation}
          onChange={(e) =>
            toggleOrientation(e.target.value as WidgetOrientation)
          }
          sx={{ width: 120 }}
        >
          <MenuItem value="horizontal">Horizontal</MenuItem>
          <MenuItem value="vertical">Vertical</MenuItem>
        </TextField>
        <TextField
          label="Width"
          type="number"
          size="small"
          value={size.width}
          onChange={(e) =>
            onSizeChange({
              ...size,
              width: clampInt(e.target.value, size.width, minW, maxW),
            })
          }
          inputProps={{ min: minW, max: maxW, step: 10 }}
          sx={{ width: 88 }}
        />
        <TextField
          label="Height"
          type="number"
          size="small"
          value={size.height}
          onChange={(e) =>
            onSizeChange({
              ...size,
              height: clampInt(e.target.value, size.height, minH, maxH),
            })
          }
          inputProps={{ min: minH, max: maxH, step: 5 }}
          sx={{ width: 88 }}
        />
        <TextField
          select
          label="Scale"
          size="small"
          value={size.scale}
          onChange={(e) =>
            onSizeChange({ ...size, scale: Number(e.target.value) })
          }
          sx={{ width: 96 }}
        >
          {[0.75, 0.9, 1, 1.15, 1.3, 1.5].map((s) => (
            <MenuItem key={s} value={s}>
              {Math.round(s * 100)}%
            </MenuItem>
          ))}
        </TextField>
        <Stack direction="row" spacing={0.75} sx={{ ml: 'auto' }}>
          {presets.map((p) => {
            const active =
              size.width === p.width &&
              size.height === p.height &&
              size.scale === p.scale;
            return (
              <Button
                key={p.label}
                size="small"
                variant={active ? 'contained' : 'outlined'}
                color={active ? 'primary' : 'inherit'}
                onClick={() =>
                  onSizeChange({
                    width: p.width,
                    height: p.height,
                    scale: p.scale,
                    orientation: size.orientation,
                  })
                }
                sx={{
                  minWidth: 0,
                  px: 1.25,
                  borderColor: 'rgba(255,255,255,0.12)',
                }}
              >
                {p.label}
              </Button>
            );
          })}
        </Stack>
      </Stack>

      <ScaledLiveFrame
        title={iframeTitle}
        url={url}
        width={size.width}
        height={size.height}
      />
    </Paper>
  );
}

export default function CompanionLiveOverlay({
  initialSource,
}: {
  initialSource?: 'stream' | 'personal';
}) {
  const initial = useMemo(() => loadLiveDesign(), []);
  const [sources, setSources] = useState<any>({});
  const [source, setSource] = useState<'personal' | 'stream'>(
    initialSource ?? initial.source,
  );
  const [accent, setAccent] = useState(initial.accent);
  const [left, setLeft] = useState(initial.left);
  const [right, setRight] = useState(initial.right);
  const [background, setBackground] = useState(initial.background);
  const [opacity, setOpacity] = useState(initial.opacity);
  const [radius, setRadius] = useState(initial.radius);
  const [delay, setDelay] = useState(initial.delay);
  const [winRate, setWinRate] = useState<WidgetSize>(initial.winRate);
  const [advantage, setAdvantage] = useState<WidgetSize>(initial.advantage);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<'' | 'win-chance' | 'advantage'>(
    '',
  );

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

  const design: LiveDesignState = useMemo(
    () => ({
      source,
      accent,
      left,
      right,
      background,
      opacity,
      radius,
      delay,
      winRate,
      advantage,
    }),
    [
      source,
      accent,
      left,
      right,
      background,
      opacity,
      radius,
      delay,
      winRate,
      advantage,
    ],
  );

  const winRateUrl = buildLiveOverlayUrl(sources[source], 'win-chance', design);
  const advantageUrl = buildLiveOverlayUrl(
    sources[source],
    'advantage',
    design,
  );

  useEffect(() => setCopiedKey(''), [winRateUrl, advantageUrl]);
  useEffect(() => {
    localStorage.setItem(LIVE_DESIGN_STORAGE_KEY, JSON.stringify(design));
  }, [design]);

  const copyLink = (key: 'win-chance' | 'advantage', url: string) => {
    void window.electron
      .copyToClipboard(url)
      .then(() => setCopiedKey(key))
      .catch(() => setError('Could not copy the overlay link.'));
  };

  const openLink = (url: string) => {
    void window.electron
      .luckyOverlayOpen(url)
      .catch((e) => setError(e.message));
  };

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '280px minmax(0, 1fr)' },
        gap: 2.5,
        overflow: 'hidden',
      }}
    >
      {/* Shared Style Controls */}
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
            onChange={(e) =>
              setSource(e.target.value as 'personal' | 'stream')
            }
          >
            <MenuItem value="personal">Live play</MenuItem>
            <MenuItem value="stream">Tournament stream setup</MenuItem>
          </TextField>

          <Stack direction="row" spacing={1}>
            {[
              ['Emerald', '#34d399', '#34d399', '#e2e8f0', '#0b1118'],
              ['Gold', '#e5c158', '#e5c158', '#e2e8f0', '#14110b'],
              ['Mono', '#e2e8f0', '#f8fafc', '#64748b', '#0b0d12'],
            ].map(([name, a, l, r, b]) => (
              <Button
                key={name}
                variant="outlined"
                size="small"
                onClick={() => {
                  setAccent(a);
                  setLeft(l);
                  setRight(r);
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
              <MenuItem value={0}>0%</MenuItem>
              <MenuItem value={25}>25%</MenuItem>
              <MenuItem value={50}>50%</MenuItem>
              <MenuItem value={75}>75%</MenuItem>
              <MenuItem value={94}>94%</MenuItem>
              <MenuItem value={100}>100%</MenuItem>
            </TextField>
            <TextField
              select
              fullWidth
              label="Corners"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            >
              <MenuItem value={0}>Square</MenuItem>
              <MenuItem value={6}>Melee</MenuItem>
              <MenuItem value={14}>Rounded</MenuItem>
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

      {/* Two Independent OBS Components */}
      <Stack
        spacing={2}
        sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto', pr: 0.5 }}
      >
        {(error || sources.error) && (
          <Alert severity="error">{error || sources.error}</Alert>
        )}

        <ComponentCard
          title="Game Win Chance %"
          testId="win-rate"
          iframeTitle="Win rate overlay preview"
          url={winRateUrl}
          size={winRate}
          horizontalPresets={[
            { label: 'S', width: 320, height: 70, scale: 0.75 },
            { label: 'M', width: 440, height: 84, scale: 1 },
            { label: 'L', width: 640, height: 108, scale: 1.3 },
          ]}
          verticalPresets={[
            { label: 'S', width: 96, height: 280, scale: 0.75 },
            { label: 'M', width: 112, height: 380, scale: 0.9 },
            { label: 'L', width: 136, height: 480, scale: 1.15 },
          ]}
          disabled={!winRateUrl || !delayValid}
          copied={copiedKey === 'win-chance'}
          onCopy={() => copyLink('win-chance', winRateUrl)}
          onOpen={() => openLink(winRateUrl)}
          onSizeChange={setWinRate}
        />

        <ComponentCard
          title="Positional Advantage Meter"
          testId="advantage"
          iframeTitle="Advantage overlay preview"
          url={advantageUrl}
          size={advantage}
          horizontalPresets={[
            { label: 'S', width: 320, height: 66, scale: 0.75 },
            { label: 'M', width: 440, height: 78, scale: 1 },
            { label: 'L', width: 640, height: 98, scale: 1.3 },
          ]}
          verticalPresets={[
            { label: 'S', width: 96, height: 280, scale: 0.75 },
            { label: 'M', width: 112, height: 380, scale: 0.9 },
            { label: 'L', width: 136, height: 480, scale: 1.15 },
          ]}
          disabled={!advantageUrl || !delayValid}
          copied={copiedKey === 'advantage'}
          onCopy={() => copyLink('advantage', advantageUrl)}
          onOpen={() => openLink(advantageUrl)}
          onSizeChange={setAdvantage}
        />
      </Stack>
    </Box>
  );
}
