import { mkdtemp, mkdir, writeFile, rm } from 'fs/promises';
import path from 'path';
import os from 'os';
import { discoverLocal } from './discovery';
test('discovers default personal folder and saved mirrors without returning account data', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lucky-discovery-'));
  try {
    await mkdir(path.join(root, 'Slippi'));
    await mkdir(path.join(root, 'Slippi Launcher'));
    await mkdir(path.join(root, 'stream'));
    await mkdir(path.join(root, 'stream', 'TV'));
    await writeFile(
      path.join(root, 'Slippi Launcher', 'Settings'),
      JSON.stringify({
        accounts: { secret: 'private' },
        settings: { enableNetplayReplays: false },
        connections: [
          {
            id: 2,
            consoleNick: 'TV',
            folderPath: path.join(root, 'stream'),
            useNicknameFolders: true,
            enableRelay: true,
            obsPassword: 'private',
          },
          { id: -1, enableRelay: true },
        ],
      }),
    );
    const probe = jest.fn(async () => true);
    const found = await discoverLocal(root, root, probe);
    expect(found.folder).toBe(path.join(root, 'Slippi'));
    expect(found.recordingEnabled).toBe(false);
    expect(found.setups).toHaveLength(1);
    expect(found.setups[0]).toMatchObject({
      folder: path.join(root, 'stream', 'TV'),
      port: 53743,
      reachable: true,
    });
    expect(probe).toHaveBeenCalledWith(53743);
    expect(JSON.stringify(found)).not.toContain('private');
    await writeFile(path.join(root, 'Slippi Launcher', 'Settings'), 'broken');
    expect((await discoverLocal(root, root, async () => false)).setups).toEqual(
      [],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
