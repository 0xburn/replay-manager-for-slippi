import path from 'path';
import { randomUUID } from 'crypto';
import { open, readdir, stat } from 'fs/promises';
import { SlippiGame } from '@slippi/slippi-js/node';
import { LuckyClient } from './client';
import { EventFramer } from './wire';
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// Follow real dated directories only. Symlinks and other filesystem entries are
// not game files, and files can disappear while Dolphin rotates its output.
// When minDirMtimeMs is set, skip historical subdirectories that have not been
// modified since Live Play started so large libraries do not trigger thousands
// of stat() calls per second.
async function gameFiles(
  folder: string,
  minDirMtimeMs?: number,
  isRoot = true,
): Promise<string[]> {
  const result: string[] = [];
  let entries;
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch (e: any) {
    if (e.code === 'ENOENT' && !isRoot) return result;
    throw e;
  }
  for (const entry of entries) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      if (minDirMtimeMs !== undefined) {
        try {
          const info = await stat(file);
          if (info.mtimeMs < minDirMtimeMs) continue;
        } catch (e: any) {
          if (e.code === 'ENOENT') continue;
          throw e;
        }
      }
      result.push(...(await gameFiles(file, minDirMtimeMs, false)));
    } else if (entry.isFile() && entry.name.endsWith('.slp')) result.push(file);
  }
  return result;
}
export default class LivePlay {
  private abort?: AbortController;
  private grant: any;
  private running = false;
  private starting = false;
  private error = '';
  private names: string[] = [];
  private characters: Array<{ id: number; color: number }> = [];
  constructor(private client: LuckyClient) {}
  snapshot() {
    return {
      running: this.running,
      error: this.error,
      players: this.names,
      characters: this.characters,
      overlayUrl: this.grant?.overlayUrl,
    };
  }
  async start(folder: string) {
    if (this.running || this.starting) throw new Error('Stop live play first.');
    this.starting = true;
    try {
      if (!path.isAbsolute(folder) || !(await stat(folder)).isDirectory())
        throw new Error('Choose the folder where game data is saved.');
      const abort = new AbortController();
      this.abort = abort;
      this.running = true;
      this.error = '';
      this.names = [];
      this.characters = [];
      this.run(folder, abort.signal)
        .catch((e) => {
          if (this.abort === abort && !abort.signal.aborted)
            this.error = e.message;
        })
        .finally(() => {
          if (this.abort === abort) {
            this.running = false;
            this.names = [];
            this.characters = [];
          }
        });
    } finally {
      this.starting = false;
    }
  }
  stop() {
    this.abort?.abort();
    this.running = false;
    this.names = [];
    this.characters = [];
    this.grant = undefined;
  }
  private async run(folder: string, signal: AbortSignal) {
    const seen = new Set<string>(),
      started = Date.now(),
      minDirMtime = started - 60000;
    while (!signal.aborted) {
      const candidates = [];
      for (const file of await gameFiles(folder, minDirMtime)) {
        if (seen.has(file)) continue;
        let info;
        try {
          info = await stat(file);
        } catch (e: any) {
          if (e.code === 'ENOENT') continue;
          throw e;
        }
        if (info.mtimeMs >= started - 2000)
          candidates.push({ file, time: info.mtimeMs });
        else seen.add(file);
      }
      candidates.sort((a, b) => a.time - b.time);
      if (!candidates.length) {
        await pause(250);
        continue;
      }
      const file = candidates[0].file;
      let settings;
      try {
        settings = new SlippiGame(file).getSettings();
      } catch {
        /* The file can still be opening. */
      }
      if (!settings) {
        if (candidates.length > 1) seen.add(file);
        await pause(100);
        continue;
      }
      seen.add(file);
      if (settings.isTeams || settings.players.length !== 2) continue;
      this.names = settings.players.map(
        (p, i) => p.displayName || p.connectCode || `Player ${i + 1}`,
      );
      this.characters = settings.players.map((p) => ({
        id: Number.isInteger(p.characterId) ? Number(p.characterId) : -1,
        color: Number.isInteger(p.characterColor) ? Number(p.characterColor) : 0,
      }));
      let nextGrant;
      try {
        nextGrant = await this.client.api('live-sessions', 'POST', {
          mode: 'personal',
          setId: randomUUID(),
          setupId: 'local-play',
          bestOf: null,
          players: settings.players.map((p, i) => ({
            id: String(i + 1),
            idType: 'anonymous',
            port: p.port,
            name: this.names[i],
          })),
          ...(this.grant?.expiresAt > Date.now()
            ? { replaceGrant: this.grant.ingestToken }
            : {}),
        });
      } catch (e: any) {
        if (signal.aborted) return;
        this.names = [];
        if (e?.code === 'invalid_credentials') throw e;
        this.error =
          e instanceof Error ? e.message : 'Could not connect live analytics.';
        await pause(2000);
        continue;
      }
      if (signal.aborted) return;
      this.grant = nextGrant;
      const epoch = randomUUID();
      let reset: Response;
      try {
        reset = await fetch(this.grant.ingestUrl, {
          method: 'HEAD',
          headers: {
            Authorization: `Bearer ${this.grant.ingestToken}`,
            'X-Relay-Epoch': epoch,
          },
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
        });
      } catch {
        if (signal.aborted) return;
        this.names = [];
        this.error = 'Could not connect live analytics.';
        await pause(2000);
        continue;
      }
      if (reset.status === 429) {
        this.names = [];
        this.error = 'Live analytics is busy. Try again shortly.';
        await pause(2000);
        continue;
      }
      if (!reset.ok) {
        this.names = [];
        this.error = 'Could not connect live analytics.';
        await pause(2000);
        continue;
      }
      try {
        this.error = '';
        await this.tail(file, folder, epoch, signal, minDirMtime);
        this.error = '';
      } catch (e) {
        if (signal.aborted) return;
        this.error = e instanceof Error ? e.message : 'Game data interrupted.';
      } finally {
        this.names = [];
        this.characters = [];
      }
    }
  }
  private async tail(
    file: string,
    folder: string,
    epoch: string,
    signal: AbortSignal,
    minDirMtime?: number,
  ) {
    let offset = 0,
      sequence = 0,
      ended = false,
      changed = false,
      lastGrowth = Date.now();
    let pending: Buffer[] = [];
    const framer = new EventFramer((event, command) => {
      pending.push(Buffer.from(event));
      if (command === 0x39) {
        ended = true;
        return false;
      }
    });
    let nextFileCheck = 0;
    try {
      while (!signal.aborted) {
        if (Date.now() >= nextFileCheck) {
          nextFileCheck = Date.now() + 1000;
          for (const candidate of await gameFiles(folder, minDirMtime)) {
            if (path.resolve(candidate) === path.resolve(file)) continue;
            try {
              if ((await stat(candidate)).mtimeMs > lastGrowth) {
                changed = true;
                break;
              }
            } catch (e: any) {
              if (e.code !== 'ENOENT') throw e;
            }
          }
        }
        if (changed) return;
        const handle = await open(file, 'r');
        try {
          const size = (await handle.stat()).size;
          if (size < 15) {
            await pause(100);
            continue;
          }
          const header = Buffer.alloc(15);
          await handle.read(header, 0, 15, 0);
          if (
            !header
              .subarray(0, 11)
              .equals(
                Buffer.from([123, 85, 3, 114, 97, 119, 91, 36, 85, 35, 108]),
              )
          )
            throw new Error('Game data is not readable.');
          const declared = header.readUInt32BE(11),
            available = declared || size - 15;
          if (available < offset) throw new Error('Game data was replaced.');
          if (declared && declared + 15 > size) {
            await pause(100);
            continue;
          }
          while (offset < available && !signal.aborted) {
            const buffer = Buffer.alloc(Math.min(65536, available - offset));
            const { bytesRead } = await handle.read(
              buffer,
              0,
              buffer.length,
              15 + offset,
            );
            if (!bytesRead) break;
            framer.push(buffer.subarray(0, bytesRead));
            offset += bytesRead;
            lastGrowth = Date.now();
            const data = Buffer.concat(pending);
            pending = [];
            for (let i = 0; i < data.length; i += 65536)
              await this.send(
                data.subarray(i, i + 65536),
                sequence++,
                epoch,
                signal,
              );
            if (ended) return;
          }
          if (declared && offset === declared)
            throw new Error('Game ended without a complete result.');
        } finally {
          await handle.close();
        }
        if (Date.now() - lastGrowth > 60000) return;
        await pause(100);
      }
    } finally {
    }
  }
  private async send(
    data: Buffer,
    sequence: number,
    epoch: string,
    signal: AbortSignal,
  ) {
    for (let attempt = 0; attempt < 8; attempt++) {
      if (signal.aborted) throw new Error('Stopped');
      if (this.grant.expiresAt - Date.now() < 120000) {
        const next = await this.client.api('live-sessions', 'POST', {
          previousGrant: this.grant.ingestToken,
        });
        if (signal.aborted) throw new Error('Stopped');
        Object.assign(this.grant, next);
      }
      const requestAbort = new AbortController(),
        cancel = () => requestAbort.abort();
      signal.addEventListener('abort', cancel, { once: true });
      const timer = setTimeout(cancel, 10000);
      try {
        const response = await fetch(this.grant.ingestUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.grant.ingestToken}`,
            'Content-Type': 'application/octet-stream',
            'X-Sequence': String(sequence),
            'X-Relay-Epoch': epoch,
          },
          body: data,
          signal: requestAbort.signal,
          redirect: 'error',
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.nextSequence === sequence + 1) return;
        if (response.status < 500 && response.status !== 429)
          throw Object.assign(
            new Error(
              'Live session ended. Stop and start live play to reconnect.',
            ),
            { fatal: true },
          );
      } catch (e: any) {
        if (e.fatal || signal.aborted) throw e;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
      }
      await pause(Math.min(5000, 250 * 2 ** attempt));
    }
    throw new Error('Could not send live game data. Check your connection.');
  }
}
