/** @jest-environment node */
import { mkdtemp, writeFile, readFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import Mirroring from './mirroring';
jest.mock('../replay', () => ({ getReplaysInDir: jest.fn() }));
const { getReplaysInDir } = jest.requireMock('../replay');
const context = {
  tournament: 'tournament/test',
  setId: '1',
  setupId: 'stream',
  bestOf: 3,
  players: [
    { id: '1', name: 'A', port: 1 },
    { id: '2', name: 'B', port: 4 },
  ],
  priorGames: [],
};
async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mirror-test-'));
  const enqueue = jest.fn(async () => {});
  const mirror = new Mirroring(
    root,
    { api: jest.fn(async () => ({})) } as any,
    enqueue,
  );
  return { root, mirror, enqueue };
}
test('captures finalized games and hands one set to durable queue', async () => {
  const { root, mirror, enqueue } = await setup();
  const files = [];
  for (let i = 0; i < 3; i++) {
    const filePath = path.join(root, `game${i}.slp`);
    const bytes = Buffer.alloc(32);
    bytes.writeUInt32BE(10, 11);
    await writeFile(filePath, bytes);
    files.push({
      fileName: `game${i}.slp`,
      filePath,
      startAt: new Date(i * 100000),
      lastFrame: 5000,
      isTeams: false,
      invalidReasons: [],
      players: [
        { port: 1, playerType: 0, isWinner: true },
        { port: 4, playerType: 0, isWinner: false },
      ],
    });
  }
  // Seed a captured-session journal to exercise crash recovery independently of sockets.
  await writeFile(
    path.join(root, 'session.json'),
    JSON.stringify({
      id: 'test',
      config: {
        folder: root,
        context,
        archive: {
          players: { entrant1: [{ name: 'A' }], entrant2: [{ name: 'B' }] },
        },
      },
      files: [],
      seen: [],
    }),
  );
  await mirror.init();
  (mirror as any).running = true;
  getReplaysInDir.mockResolvedValue({ replays: files });
  await mirror.scan();
  expect(enqueue).toHaveBeenCalledTimes(1);
  const sources = enqueue.mock.calls[0] as any;
  expect(sources[0]).toBe('tournament/test');
  expect(sources[2]).toHaveLength(3);
  const archived = JSON.parse(await readFile(sources[2][0].source, 'utf8'));
  expect(archived.scores.map((s: any) => s.slots[0].score)).toEqual([0, 1]);
  expect(archived.finalScore.slots.map((s: any) => s.score)).toEqual([2, 0]);
  expect(mirror.snapshot().session?.submitted).toBe(true);
  const resumed = new Mirroring(root, {} as any, enqueue);
  await resumed.init();
  expect(resumed.snapshot().running).toBe(false);
  expect(resumed.snapshot().session?.files).toHaveLength(2);
});
test('unreviewed games cannot be uploaded or silently discarded', async () => {
  const { root, mirror, enqueue } = await setup();
  await writeFile(
    path.join(root, 'session.json'),
    JSON.stringify({
      id: 'test',
      config: { folder: root, context, archive: {} },
      seen: [],
      files: [{ file: 'game', winner: -1, accepted: null }],
    }),
  );
  await mirror.init();
  await expect(mirror.finish()).rejects.toThrow('Review');
  await expect(mirror.decide(0, true)).rejects.toThrow('manually');
  expect(enqueue).not.toHaveBeenCalled();
  await mirror.decide(0, false);
  expect(mirror.snapshot().session?.files[0].accepted).toBe(false);
});
test('including the deciding game while running finishes immediately without opening a replacement live session', async () => {
  const { root, mirror, enqueue } = await setup();
  const api = (mirror as any).client.api as jest.Mock;
  const g1 = path.join(root, 'g1.slp');
  const g2 = path.join(root, 'g2.slp');
  await writeFile(g1, Buffer.alloc(32));
  await writeFile(g2, Buffer.alloc(32));
  await writeFile(
    path.join(root, 'session.json'),
    JSON.stringify({
      id: 'deciding',
      config: {
        live: true,
        folder: root,
        host: '127.0.0.1',
        port: 53741,
        context,
        archive: {
          players: { entrant1: [{ name: 'A' }], entrant2: [{ name: 'B' }] },
        },
      },
      seen: ['g1.slp', 'g2.slp'],
      files: [
        {
          file: g1,
          name: 'g1.slp',
          winner: 0,
          ports: [1, 4],
          frames: 4000,
          startAt: new Date(1000).toISOString(),
          accepted: true,
        },
        {
          file: g2,
          name: 'g2.slp',
          winner: 0,
          ports: [1, 4],
          frames: 1500,
          startAt: new Date(2000).toISOString(),
          accepted: null,
        },
      ],
    }),
  );
  await mirror.init();
  (mirror as any).running = true;
  await mirror.decide(1, true);
  expect(enqueue).toHaveBeenCalledTimes(1);
  expect(api).not.toHaveBeenCalled();
  expect(mirror.snapshot().running).toBe(false);
  expect(mirror.snapshot().session?.submitted).toBe(true);
});
test('concurrent start calls are rejected cleanly while setup is starting', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mirror-race-'));
  let releaseApi!: (v: any) => void;
  const api = jest.fn(
    () =>
      new Promise((resolve) => {
        releaseApi = resolve;
      }),
  );
  const mirror = new Mirroring(root, { api } as any, jest.fn(async () => {}));
  const cfg = {
    live: true,
    host: '127.0.0.1',
    port: 53741,
    folder: root,
    context,
    archive: {} as any,
  };
  const first = mirror.start(cfg);
  await new Promise((r) => setTimeout(r, 20));
  await expect(mirror.start(cfg)).rejects.toThrow('Stop the current setup');
  releaseApi(undefined);
  await first;
  mirror.stop();
});
