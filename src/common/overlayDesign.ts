export type OverlayPreset = 'player' | 'matchup' | 'badge' | 'head-to-head';
export type OverlayDesignOptions = {
  preset: OverlayPreset;
  side: 'left' | 'right';
  accent: string;
  background: string;
  opacity: number;
  radius: number;
  stats: string[];
};
export const OVERLAY_STATS = [
  { field: 'elo', label: 'Elo' },
  { field: 'luckyRank', label: 'Lucky Rank' },
  { field: 'primaryRegion', label: 'Region' },
  { field: 'characterName', label: 'Character' },
  { field: 'playerClass.name', label: 'Player Class' },
  { field: 'advancedStats.opkPlus', label: 'OPK+' },
  { field: 'advancedStats.defPlus', label: 'DEF+' },
  { field: 'advancedStats.neutralPlus', label: 'Neutral+' },
];
export const DEFAULT_OVERLAY_DESIGN: OverlayDesignOptions = {
  preset: 'player',
  side: 'left',
  accent: '#34d399',
  background: '#0b1118',
  opacity: 94,
  radius: 20,
  stats: ['elo', 'luckyRank', 'primaryRegion'],
};
export function createOverlayDesign(options: OverlayDesignOptions) {
  const hex = (value: string, fallback: string) =>
    /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
  const accent = hex(options.accent, '#34d399'),
    background = hex(options.background, '#0b1118');
  const opacity = Number.isFinite(options.opacity)
    ? Math.max(0, Math.min(100, options.opacity))
    : 94;
  const radius = Number.isFinite(options.radius)
    ? Math.max(0, Math.min(32, options.radius))
    : 20;
  const side = options.side === 'right' ? 'right' : 'left';
  const fields = OVERLAY_STATS.filter((s) =>
    options.stats.includes(s.field),
  ).slice(0, 4);
  const stats = (who: string) =>
    fields
      .map(
        (s) =>
          `<div class="stat"><small>${s.label}</small><strong>{{${who}.${s.field}}}</strong></div>`,
      )
      .join('');
  const logo =
    '<img class="logo" src="https://luckystats.gg/brand/l7-mark-256.png" alt="Lucky Stats">';
  const player = (who: string) =>
    `<div class="identity"><span class="eyebrow">{{${who}.characterName}}</span><h1>{{${who}.gamerTag}}</h1></div>`;
  let name = 'Player card',
    width = 620,
    height = 210;
  let content = `<header>${logo}<span class="eyebrow">{{tournament.name}}</span></header>${player(
    side,
  )}<div class="stats">${stats(side)}</div>`;
  if (options.preset === 'matchup') {
    name = 'Matchup';
    width = 960;
    height = fields.length > 3 ? 280 : 240;
    content = `<header>${logo}<span class="eyebrow">{{tournament.name}}</span><span class="label">MATCHUP</span></header><div class="match"><div>${player(
      'left',
    )}<div class="stats">${stats(
      'left',
    )}</div></div><div class="versus">VS</div><div class="opponent">${player(
      'right',
    )}<div class="stats">${stats('right')}</div></div></div>`;
  } else if (options.preset === 'badge') {
    name = 'Stat badge';
    width = 400;
    height = 112;
    const field = fields[0] || OVERLAY_STATS[0];
    content = `<div class="badge-body">${logo}<div><span class="eyebrow">{{${side}.gamerTag}}</span><div class="badge-value">{{${side}.${field.field}}}<small>${field.label}</small></div></div></div>`;
  } else if (options.preset === 'head-to-head') {
    name = 'Head to head';
    width = 760;
    height = 185;
    content = `<header>${logo}<span class="eyebrow">HEAD TO HEAD</span><span class="label">{{h2h.totalSets}} SETS</span></header><div class="match history"><div>${player(
      'left',
    )}</div><div class="record">{{h2h.player1Wins}}<span>:</span>{{h2h.player2Wins}}</div><div class="opponent">${player(
      'right',
    )}</div></div>`;
  }
  const alpha = Math.round(opacity * 2.55)
    .toString(16)
    .padStart(2, '0');
  return {
    name,
    width,
    height,
    html: `<section class="graphic ${options.preset}">${content}</section>`,
    css: `/* companion-design:${encodeURIComponent(
      JSON.stringify({ ...options, accent, background, opacity, radius }),
    )} */
*{box-sizing:border-box}body{font-family:Inter,Arial,sans-serif;color:#f8fafc;letter-spacing:-.02em}
.graphic{position:relative;margin:8px;padding:20px 26px;height:calc(100% - 16px);overflow:hidden;border:1px solid ${accent}38;border-radius:${radius}px;background:linear-gradient(115deg,${accent}18,transparent 46%),${background}${alpha};box-shadow:0 4px 18px #0003}
.graphic:before{content:"";position:absolute;inset:0 auto 0 0;width:4px;background:${accent}}
header{display:flex;align-items:center;gap:10px;height:24px;margin-bottom:13px}.logo{width:28px;height:28px;object-fit:contain;flex:none}
.eyebrow{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#c2cad6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.label{margin-left:auto;color:${accent};font-weight:800;font-size:11px;letter-spacing:.14em}
.identity{min-width:0}.identity>.eyebrow{color:${accent};font-size:10px}h1{margin:3px 0 0;font-size:34px;line-height:1.08;font-weight:850;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stats{display:flex;gap:24px;margin-top:15px;min-width:0}.stat{min-width:0}.stat small{display:block;font-size:9px;text-transform:uppercase;letter-spacing:.12em;color:#a8b4c5;margin-bottom:5px}.stat strong{display:block;max-width:180px;font-size:17px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.match{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:24px;align-items:center}.opponent{text-align:right;min-width:0}.opponent .stats{justify-content:flex-end}.versus{font-size:13px;font-weight:900;color:${accent};border:1px solid ${accent}55;border-radius:50%;padding:12px}
.matchup .stats{gap:18px;flex-wrap:wrap}.matchup .stat strong{font-size:16px;max-width:130px}.matchup h1{font-size:36px}
.badge-body{display:flex;align-items:center;gap:16px;height:100%}.badge-body .logo{width:40px;height:40px}.badge-value{display:flex;align-items:baseline;gap:12px;font-size:32px;font-weight:850;line-height:1.1;max-width:270px;overflow:hidden}.badge-value small{font-size:11px;color:${accent};white-space:nowrap}
.history h1{font-size:25px}.record{display:flex;gap:14px;align-items:center;color:${accent};font-size:40px;font-weight:850;white-space:nowrap}.record span{font-size:22px;color:#667589}.history{margin-top:22px}
`,
  };
}

export function readOverlayDesign(css: string): OverlayDesignOptions | null {
  const match = css.match(/\/\* companion-design:([^*]{1,5000}) \*\//);
  if (!match) return null;
  try {
    const value = JSON.parse(decodeURIComponent(match[1]));
    if (
      !['player', 'matchup', 'badge', 'head-to-head'].includes(value.preset) ||
      !['left', 'right'].includes(value.side) ||
      !Array.isArray(value.stats)
    )
      return null;
    return {
      ...DEFAULT_OVERLAY_DESIGN,
      ...value,
      stats: value.stats
        .filter((f: unknown) => OVERLAY_STATS.some((s) => s.field === f))
        .slice(0, 4),
    };
  } catch {
    return null;
  }
}
