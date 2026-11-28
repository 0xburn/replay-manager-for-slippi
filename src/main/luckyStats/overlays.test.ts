import OverlayTools from './overlays';
import {
  createOverlayDesign,
  DEFAULT_OVERLAY_DESIGN,
  readOverlayDesign,
} from '../../common/overlayDesign';

test('overlay selection serializes changes and preserves the stable OBS session', async () => {
  let saved = '';
  const calls: any[] = [];
  const client: any = {
    api: async (_: string, __: string, body: any) => {
      calls.push(body);
      if (body.action === 'list') return { templates: [] };
      if (body.action === 'sync') {
        await new Promise((r) => setTimeout(r, 5));
        return { session: { id: 'session', players: body.context.players } };
      }
      return { session: { id: 'session' } };
    },
  };
  const tools = new OverlayTools(
    client,
    () => saved,
    (id) => {
      saved = id;
    },
  );
  await Promise.all([
    tools.action({ action: 'sync', context: { players: ['A', 'B'] } }),
    tools.action({ action: 'sync', context: { players: ['C', 'D'] } }),
  ]);
  expect(calls[0].sessionId).toBeUndefined();
  expect(calls[1].sessionId).toBe('session');
  expect(tools.snapshot().session.players).toEqual(['C', 'D']);
  expect(saved).toBe('session');
  tools.reset();
  expect(saved).toBe('');
  expect(tools.snapshot().session).toBeUndefined();
});

test('expired overlay sessions are cleared instead of preventing a new session', async () => {
  let saved = 'expired';
  const client: any = {
    api: async (_: string, __: string, body: any) => {
      if (body.action === 'list') return { templates: [] };
      throw Object.assign(new Error(), { code: 'overlay_session_expired' });
    },
  };
  const tools = new OverlayTools(
    client,
    () => saved,
    (id) => {
      saved = id;
    },
  );
  expect((await tools.load()).session).toBeUndefined();
  expect(saved).toBe('');
});

test('all fresh presets preserve custom settings without allowing CSS injection', () => {
  for (const preset of [
    'player',
    'matchup',
    'badge',
    'head-to-head',
  ] as const) {
    const options = { ...DEFAULT_OVERLAY_DESIGN, preset, accent: '#b2a0ff' };
    const design = createOverlayDesign(options);
    expect(readOverlayDesign(design.css)).toEqual(options);
    expect(design.width).toBeGreaterThan(0);
    expect(design.height).toBeGreaterThan(0);
    expect(design.html).toContain(
      'https://luckystats.gg/brand/l7-mark-256.png',
    );
  }
  const unsafe = createOverlayDesign({
    ...DEFAULT_OVERLAY_DESIGN,
    accent: 'red; background:url(https://bad)',
    background: '</style>',
    radius: NaN,
    opacity: Infinity,
  });
  expect(unsafe.css).not.toContain('url(https://bad)');
  expect(unsafe.css).not.toContain('</style>');
  expect(unsafe.css).not.toContain('NaN');
});

test('account disconnect discards in-flight and queued overlay mutations', async () => {
  let resolve: (value: any) => void = () => {};
  let saved = '';
  const client: any = {
    api: jest.fn(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    ),
  };
  const tools = new OverlayTools(
    client,
    () => saved,
    (id) => {
      saved = id;
    },
  );
  const first = tools.action({ action: 'sync', context: {} });
  const second = tools.action({ action: 'sync', context: {} });
  const results = Promise.allSettled([first, second]);
  await Promise.resolve();
  tools.reset();
  resolve({ session: { id: 'old-account' } });
  expect((await results).map((r) => r.status)).toEqual([
    'rejected',
    'rejected',
  ]);
  expect(client.api).toHaveBeenCalledTimes(1);
  expect(saved).toBe('');
  expect(tools.snapshot().session).toBeUndefined();
});

test('malformed overlay responses preserve a usable workspace', async () => {
  const tools = new OverlayTools(
    { api: async () => ({}) } as any,
    () => '',
    () => {},
  );
  await expect(tools.load()).rejects.toThrow('Could not load saved designs');
  expect(tools.snapshot().templates).toEqual([]);
});

test('deleting a template removes it even when server returns no template object', async () => {
  const client: any = {
    api: async (_: string, __: string, body: any) => {
      if (body.action === 'list')
        return { templates: [{ id: 't1', name: 'Card', css: '', html: '' }] };
      if (body.action === 'delete') return { deleted: true };
      return {};
    },
  };
  const tools = new OverlayTools(
    client,
    () => '',
    () => {},
  );
  await tools.load();
  expect(tools.snapshot().templates).toHaveLength(1);
  const after = await tools.action({ action: 'delete', id: 't1' });
  expect(after.templates).toEqual([]);
});
