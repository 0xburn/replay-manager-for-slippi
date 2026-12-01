import OverlayTools from './overlays';
import OverlayServer from './overlayServer';
import { discoverLocal } from './discovery';
import { app, dialog, ipcMain, safeStorage, shell } from 'electron';
import Store from 'electron-store';
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import { readdir, readFile } from 'fs/promises';
import { contextSetId, contextTournament } from './context';
import LuckyQueue, { SourceFile } from './queue';
import { LuckyClient } from './client';
import LuckyLogin from './login';
import Mirroring from './mirroring';
import LivePlay from './livePlay';

let queue: LuckyQueue;
let mirror: Mirroring;
let livePlay: LivePlay;
let overlays: OverlayTools;
let overlayServer: OverlayServer;
let overlayServerError = '';
const localOverlayStore = new Store<{ port: number; token: string }>({
  name: 'lucky-stats-local-overlay',
  configFileMode: 0o600,
});
const overlayStore = new Store<{ sessionId: string }>({
  name: 'lucky-stats-overlays',
});
let key = '';
let error: string | undefined;
let initialized: Promise<void> | undefined;
const store = new Store<{ encryptedKey: string; keyFingerprint: string }>({
  name: 'lucky-stats',
});
function secureStorage() {
  if (
    !safeStorage.isEncryptionAvailable() ||
    (process.platform === 'linux' &&
      safeStorage.getSelectedStorageBackend() === 'basic_text')
  )
    throw new Error(
      'An OS credential store is required to connect Lucky Stats.',
    );
}
export function initLuckyStats(parryKey: () => string = () => '') {
  initialized ??= (async () => {
    const encrypted = store.get('encryptedKey');
    if (encrypted) {
      try {
        secureStorage();
        key = safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
      } catch {
        error =
          'Could not unlock the upload key. Unlock your OS credential store and restart the app.';
      }
    }
    queue = new LuckyQueue(
      path.join(app.getPath('userData'), 'lucky-stats-uploads'),
      new LuckyClient(() => key, undefined, parryKey),
      () => Boolean(key),
    );
    await queue.init();
    mirror = new Mirroring(
      path.join(app.getPath('userData'), 'lucky-stats-mirroring'),
      new LuckyClient(() => key, undefined, parryKey),
      async (t, s, f) => {
        if (!key || !queue.state.enabled)
          throw new Error(
            'Resume Lucky Stats uploads before finishing the set.',
          );
        await queue.enqueue(t, s, f);
      },
    );
    await mirror.init();
    livePlay = new LivePlay(new LuckyClient(() => key));
    overlays = new OverlayTools(
      new LuckyClient(() => key, undefined, parryKey),
      () => overlayStore.get('sessionId', ''),
      (id) => overlayStore.set('sessionId', id),
    );
    try {
      const token =
        localOverlayStore.get('token') || randomBytes(32).toString('hex');
      localOverlayStore.set('token', token);
      const assetRoot = app.isPackaged
        ? path.join(process.resourcesPath, 'assets')
        : path.join(app.getAppPath(), 'assets');
      const charactersDir = app.isPackaged
        ? path.join(process.resourcesPath, 'assets', 'characters')
        : path.join(app.getAppPath(), 'src', 'renderer', 'characters');
      overlayServer = new OverlayServer(
        token,
        await readFile(path.join(assetRoot, 'live-overlay.html'), 'utf8'),
        (source) => {
          if (!key) return undefined;
          const state =
            source === 'personal' ? livePlay.snapshot() : mirror.snapshot();
          return state.running ? state.overlayUrl : undefined;
        },
        fetch,
        (source) => {
          if (!key) return undefined;
          const state =
            source === 'personal' ? livePlay.snapshot() : mirror.snapshot();
          return state.running ? state.characters : undefined;
        },
        charactersDir,
      );
      const port = await overlayServer.start(
        localOverlayStore.get('port', 53790),
      );
      localOverlayStore.set('port', port);
    } catch {
      overlayServerError =
        'The local overlay port is unavailable. Close another Companion instance and restart.';
    }
    setInterval(() => {
      if (key) overlays.touch().catch(() => {});
    }, 60000).unref();
    setInterval(() => {
      Promise.all([queue.tick(), queue.poll()]).catch(() => {
        error = 'Could not save upload progress. Check available disk space.';
      });
    }, 1000).unref();
  })();
  const connect = async (
    value: string,
    current: () => boolean = () => true,
  ) => {
    await initialized;
    if (typeof value !== 'string' || !/^l7u_[0-9a-f]{64}$/.test(value.trim()))
      throw new Error('Enter a Lucky Stats upload key.');
    const next = value.trim();
    const fingerprint = createHash('sha256').update(next).digest('hex');
    if (
      queue.state.jobs.length &&
      fingerprint !== store.get('keyFingerprint') &&
      next !== key
    )
      throw new Error(
        'This queue belongs to its original upload key. Finish uploads using that key before changing accounts.',
      );
    secureStorage();
    const connection = await new LuckyClient(() => next).api('connection');
    if (connection.workflow !== 'per_set_until_tournament_finished')
      throw new Error('The upload API does not support per-set uploads.');
    if (!current()) return;
    if (fingerprint !== store.get('keyFingerprint')) overlays.reset();
    store.set(
      'encryptedKey',
      safeStorage.encryptString(next).toString('base64'),
    );
    store.set('keyFingerprint', fingerprint);
    key = next;
    await queue.enable(true);
    error = undefined;
  };
  const login = new LuckyLogin({
    openBrowser: (url) => shell.openExternal(url),
    connect,
  });
  app.once('before-quit', () => {
    login.cancel();
    mirror?.stop();
    livePlay?.stop();
    overlayServer?.close();
  });
  const handlers: Record<string, (...args: any[]) => unknown> = {
    luckyOverlayLoad: async () => {
      await initialized;
      if (!key) throw new Error('Log in to Lucky Stats first.');
      return overlays.load();
    },
    luckyOverlayAction: async (body: any) => {
      await initialized;
      if (!key) throw new Error('Log in to Lucky Stats first.');
      return overlays.action(body);
    },
    luckyOverlayOpen: async (url: string) => {
      const parsed = new URL(url);
      const local = ['personal', 'stream'].some((source) => {
        const base = overlayServer?.url(source as 'personal' | 'stream');
        if (!base) return false;
        const valid = new URL(base);
        return (
          parsed.origin === valid.origin &&
          parsed.pathname === valid.pathname &&
          parsed.hash === valid.hash
        );
      });
      if (
        !local &&
        (parsed.origin !== 'https://luckystats.gg' ||
          !/^\/stream\/overlay\/custom\/[a-f0-9-]{36}$/.test(parsed.pathname))
      )
        throw new Error('Invalid overlay address.');
      await shell.openExternal(url);
    },
    luckyDiscover: async () =>
      discoverLocal(
        app.getPath('appData'),
        app.getPath(process.platform === 'win32' ? 'documents' : 'home'),
      ),
    luckyOpenLiveOverlay: async () => {
      const url = overlayServer?.url('personal');
      if (!url)
        throw new Error(
          overlayServerError || 'Local overlays are unavailable.',
        );
      await shell.openExternal(url);
    },
    luckyOverlaySources: async () => {
      await initialized;
      return {
        personal: overlayServer?.url('personal'),
        stream: overlayServer?.url('stream'),
        error: overlayServerError,
      };
    },
    luckyLiveStatus: async () => {
      await initialized;
      return {
        ...livePlay.snapshot(),
        overlayUrl: overlayServer?.url('personal'),
      };
    },
    luckyLiveStart: async (folder: string) => {
      await initialized;
      if (!key) throw new Error('Connect Lucky Stats first.');
      return livePlay.start(folder);
    },
    luckyLiveStop: async () => {
      await initialized;
      livePlay.stop();
    },
    luckyLiveFolder: async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory'],
      });
      return result.canceled ? '' : result.filePaths[0];
    },
    luckyMirrorStatus: async () => {
      await initialized;
      return { ...mirror.snapshot(), overlayUrl: overlayServer?.url('stream') };
    },
    luckyMirrorStart: async (config: any) => {
      await initialized;
      if (!key) throw new Error('Connect Lucky Stats first.');
      return mirror.start(config);
    },
    luckyMirrorStop: async () => {
      await initialized;
      mirror.stop();
    },
    luckyMirrorResume: async () => {
      await initialized;
      return mirror.resume();
    },
    luckyMirrorDecide: async (index: number, include: boolean) => {
      await initialized;
      return mirror.decide(index, include);
    },
    luckyMirrorFinish: async () => {
      await initialized;
      return mirror.finish();
    },
    luckyConnection: async () => luckyConnectionStatus(),
    luckyOpenAccount: async () =>
      shell.openExternal('https://luckystats.gg/account?tab=link'),
    luckyStatus: async () => {
      await initialized;
      return { ...queue.snapshot(), error, login: login.status() };
    },
    luckyConnect: async (value: string) => {
      login.cancel();
      await connect(value);
    },
    luckyLogin: async () => {
      await initialized;
      secureStorage();
      if (queue.state.jobs.length)
        throw new Error(
          'Finish the existing upload queue before starting a new connection.',
        );
      await login.start();
    },
    luckyLoginCancel: async () => login.cancel(),
    luckyDisconnect: async () => {
      login.cancel();
      await initialized;
      if (queue.busy || queue.preparing)
        throw new Error(
          'Wait for the current transfer or status check to finish, then disconnect.',
        );
      await queue.enable(false);
      mirror.stop();
      livePlay.stop();
      overlays.reset();
      store.delete('encryptedKey');
      key = '';
    },
    luckyEnable: async (enabled: boolean) => {
      await initialized;
      if (typeof enabled !== 'boolean' || !key)
        throw new Error('Connect Lucky Stats first.');
      await queue.enable(enabled);
    },
    luckyAddFolder: async () => {
      await initialized;
      if (!key) throw new Error('Connect Lucky Stats first.');
      const result = await dialog.showOpenDialog({
        title: 'Choose a finalized set folder',
        properties: ['openDirectory'],
      });
      if (result.canceled) return;
      const dir = result.filePaths[0];
      const context = JSON.parse(
        await readFile(path.join(dir, 'context.json'), 'utf8'),
      );
      const slug = contextTournament(context);
      const entries = await readdir(dir, { withFileTypes: true });
      const files = entries
        .filter(
          (f) =>
            f.isFile() &&
            (f.name === 'context.json' ||
              f.name.toLowerCase().endsWith('.slp')),
        )
        .map((f) => ({ name: f.name, source: path.join(dir, f.name) }));
      await queue.enqueue(slug, contextSetId(context), files);
    },
    luckyCancel: async (id: string) => {
      await initialized;
      await queue.cancel(id);
    },
    luckyRetry: async (id: string) => {
      await initialized;
      await queue.retry(id);
    },
    luckyReopen: async (id: string) => {
      await initialized;
      await queue.reopen(id);
    },
    luckyFinish: async (id: string) => {
      await initialized;
      await queue.finish(id);
    },
  };
  Object.entries(handlers).forEach(([channel, handler]) => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (_event, ...args) => handler(...args));
  });
}
export async function enqueueLuckySet(
  tournament: string,
  setId: string,
  files: SourceFile[],
) {
  await initialized;
  if (!queue?.state.enabled || !key) return;
  try {
    await queue.enqueue(tournament, setId, files);
    error = undefined;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not queue game data.';
    throw e;
  }
}
export async function luckyEnabled() {
  await initialized;
  return Boolean(key && queue?.state.enabled);
}

export async function luckyConnected() {
  await initialized;
  return Boolean(key);
}
export async function luckyConnectionStatus() {
  await initialized;
  if (!key) throw new Error('Log in with Lucky Stats to continue.');
  return new LuckyClient(() => key).api('companion/connection');
}
export async function luckyStartggRequest(
  operation: string,
  variables: unknown,
) {
  await initialized;
  if (!key) throw new Error('Log in with Lucky Stats to continue.');
  return new LuckyClient(() => key).api('companion/startgg', 'POST', {
    operation,
    variables,
  });
}
