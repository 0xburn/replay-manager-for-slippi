import { readFile, stat } from 'fs/promises';
import path from 'path';
import net from 'net';

export type LocalSetup = {
  name: string;
  folder: string;
  host: string;
  port: number;
  reachable: boolean;
  relayEnabled: boolean;
};
export type Discovery = {
  folder: string;
  recordingEnabled: boolean;
  setups: LocalSetup[];
};
async function directory(value: unknown) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) return '';
  try {
    return (await stat(value)).isDirectory() ? value : '';
  } catch {
    return '';
  }
}
export async function probeRelay(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(400, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}
/** Read only the folder/connection fields; never return Launcher account credentials. */
export async function discoverLocal(
  appData: string,
  defaultRoot: string,
  probe = probeRelay,
): Promise<Discovery> {
  let config: any = {};
  try {
    const file = path.join(appData, 'Slippi Launcher', 'Settings');
    if ((await stat(file)).size <= 1024 * 1024)
      config = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    /* Launcher is optional. */
  }
  const settings = config.settings || {};
  const folder =
    (await directory(settings.rootSlpPath)) ||
    (await directory(path.join(defaultRoot, 'Slippi')));
  const connections = Array.isArray(config.connections)
    ? config.connections.slice(0, 32)
    : [];
  const setups: LocalSetup[] = [];
  for (const c of connections) {
    if (!Number.isSafeInteger(c.id) || c.id < 0 || c.id > 65535 - 53741)
      continue;
    const base = await directory(c.folderPath);
    const nick = typeof c.consoleNick === 'string' ? c.consoleNick.trim() : '';
    const named =
      c.useNicknameFolders && base && nick && !/[\\/]/.test(nick)
        ? await directory(path.join(base, nick))
        : '';
    setups.push({
      name: nick || `Setup ${c.id + 1}`,
      folder: named || base,
      host: '127.0.0.1',
      port: 53741 + c.id,
      reachable: false,
      relayEnabled: c.enableRelay === true,
    });
  }
  await Promise.all(
    setups.map(async (setup) => {
      if (setup.relayEnabled) setup.reachable = await probe(setup.port);
    }),
  );
  if (!setups.length && (await probe(53741)))
    setups.push({
      name: 'Local mirror',
      folder: '',
      host: '127.0.0.1',
      port: 53741,
      reachable: true,
      relayEnabled: true,
    });
  return {
    folder,
    recordingEnabled: settings.enableNetplayReplays !== false,
    setups,
  };
}
