/** @jest-environment node */
import { mkdtemp, readFile, writeFile, rm, symlink } from 'fs/promises';
import path from 'path';
import os from 'os';
import LivePlay from './livePlay';
const fixture = process.env.LIVE_GAME_NETPLAY_FILE;
(fixture ? test : test.skip)(
  'personal client sends complete raw events without container metadata',
  async () => {
    const bytes = await readFile(fixture!),
      raw = bytes.subarray(15, 15 + bytes.readUInt32BE(11));
    const folder = await mkdtemp(path.join(os.tmpdir(), 'live-play-'));
    const file = path.join(folder, 'game.slp');
    await writeFile(file, bytes);
    const oldFetch = global.fetch,
      received: Buffer[] = [];
    global.fetch = jest.fn(async (_url, options: any) => {
      expect(options.headers['X-Sequence']).toBe(String(received.length));
      expect(options.headers['X-Relay-Epoch']).toBe('epoch');
      expect(options.body.length).toBeLessThanOrEqual(65536);
      received.push(Buffer.from(options.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ nextSequence: received.length }),
      } as Response;
    }) as any;
    try {
      const client = new LivePlay({} as any);
      (client as any).grant = {
        ingestUrl: 'https://fixture.invalid',
        ingestToken: 'fixture',
        expiresAt: Date.now() + 3600000,
      };
      await (client as any).tail(
        file,
        folder,
        'epoch',
        new AbortController().signal,
      );
      expect(Buffer.concat(received).equals(raw)).toBe(true);
    } finally {
      global.fetch = oldFetch;
      await rm(folder, { recursive: true, force: true });
    }
  },
);

test('personal watcher ignores broken symlinks and stays armed', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'live-play-links-'));
  const client = new LivePlay({} as any);
  try {
    await symlink(
      path.join(folder, 'missing'),
      path.join(folder, 'socket-link'),
    );
    await client.start(folder);
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(client.snapshot()).toMatchObject({ running: true, error: '' });
  } finally {
    client.stop();
    await rm(folder, { recursive: true, force: true });
  }
});

test('concurrent start calls reject without spawning duplicate watchers', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'live-play-race-'));
  const client = new LivePlay({} as any);
  try {
    const first = client.start(folder);
    const second = client.start(folder);
    const results = await Promise.allSettled([first, second]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  } finally {
    client.stop();
    await rm(folder, { recursive: true, force: true });
  }
});

test('send treats non-JSON 4xx responses as fatal without retrying 8 times', async () => {
  const oldFetch = global.fetch;
  const fetchMock = jest.fn(async () => ({
    ok: false,
    status: 401,
    json: async () => {
      throw new SyntaxError('Unexpected token <');
    },
  }));
  global.fetch = fetchMock as any;
  try {
    const client = new LivePlay({} as any);
    (client as any).grant = {
      ingestUrl: 'https://fixture.invalid',
      ingestToken: 'fixture',
      expiresAt: Date.now() + 3600000,
    };
    await expect(
      (client as any).send(
        Buffer.from([1, 2, 3]),
        0,
        'epoch',
        new AbortController().signal,
      ),
    ).rejects.toThrow('Live session ended');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    global.fetch = oldFetch;
  }
});
