/** @jest-environment node */
import OverlayServer from './overlayServer';
import { get } from 'http';
const token = 'a'.repeat(64);
const id1 = '11111111-1111-1111-1111-111111111111',
  id2 = '22222222-2222-2222-2222-222222222222';
const grant = (id: string) =>
  `https://luckystats.gg/api/live-game/overlay#${id}/claims.${'b'.repeat(43)}`;
test('one local OBS link follows games, coalesces widgets and rejects unauthenticated/cross-origin reads', async () => {
  let active: string | undefined;
  const upstream = jest.fn(
    async (url: string) =>
      new Response(
        JSON.stringify({
          sessionId: url.includes(id1) ? id1 : id2,
          status: 'live',
        }),
        { status: 200 },
      ),
  );
  const server = new OverlayServer(
    token,
    '<title>Overlay</title>',
    () => active,
    upstream as any,
  );
  try {
    const port = await server.start(0),
      origin = `http://127.0.0.1:${port}`;
    const stable = server.url('personal');
    const endpoint = origin + '/v1/sessions/personal/snapshot';
    const headers = { Authorization: 'Bearer ' + token };
    expect((await fetch(endpoint)).status).toBe(401);
    expect(
      (
        await fetch(endpoint, {
          headers: { Authorization: 'Bearer ' + 'é'.repeat(64) },
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await fetch(endpoint, {
          headers: { ...headers, Origin: 'https://bad.example' },
        })
      ).status,
    ).toBe(403);
    expect(
      await new Promise((resolve) => {
        get(
          endpoint,
          { headers: { ...headers, Host: 'bad.example' } },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          },
        );
      }),
    ).toBe(403);
    expect((await (await fetch(endpoint, { headers })).json()).status).toBe(
      'waiting',
    );
    expect(upstream).not.toHaveBeenCalled();
    active = grant(id1);
    const widgets = await Promise.all([
      fetch(endpoint, { headers }),
      fetch(endpoint, { headers }),
    ]);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect((await widgets[0].json()).sessionId).toBe(id1);
    active = grant(id2);
    expect((await (await fetch(endpoint, { headers })).json()).sessionId).toBe(
      id2,
    );
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(server.url('personal')).toBe(stable);
    active = 'http://169.254.169.254/';
    expect((await fetch(endpoint, { headers })).status).toBe(503);
    expect(upstream).toHaveBeenCalledTimes(2);
    active = undefined;
    expect((await (await fetch(endpoint, { headers })).json()).status).toBe(
      'waiting',
    );
  } finally {
    server.close();
  }
});

test('transient upstream failures are evicted from cache immediately', async () => {
  let attempt = 0;
  const upstream = jest.fn(async () => {
    attempt += 1;
    if (attempt === 1) return new Response('error', { status: 502 });
    return new Response(JSON.stringify({ sessionId: id1, status: 'live' }), {
      status: 200,
    });
  });
  const server = new OverlayServer(
    token,
    '<title>Overlay</title>',
    () => grant(id1),
    upstream as any,
  );
  try {
    const port = await server.start(0);
    const endpoint = `http://127.0.0.1:${port}/v1/sessions/personal/snapshot`;
    const headers = { Authorization: 'Bearer ' + token };
    expect((await fetch(endpoint, { headers })).status).toBe(503);
    const recovered = await fetch(endpoint, { headers });
    expect(recovered.status).toBe(200);
    expect((await recovered.json()).status).toBe('live');
    expect(upstream).toHaveBeenCalledTimes(2);
  } finally {
    server.close();
  }
});
