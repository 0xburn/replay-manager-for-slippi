import net from 'net';
import path from 'path';
import { randomUUID } from 'crypto';
import { mkdir, readdir, readFile, writeFile, rename } from 'fs/promises';
import { Context } from '../../common/types';
import { getReplaysInDir } from '../replay';
import { LuckyClient } from './client';
import { SourceFile } from './queue';
import { EventFramer } from './wire';

// Drain our relay client independently of slow cloud requests, with a hard bound.
async function* relayChunks(socket: net.Socket) {
  const queue: Buffer[] = [];
  let bytes = 0,
    ended = false,
    failure: Error | undefined,
    wake: (() => void) | undefined;
  const notify = () => {
    wake?.();
    wake = undefined;
  };
  socket.on('data', (chunk: Buffer) => {
    bytes += chunk.length;
    if (bytes > 8 * 1024 * 1024) {
      failure = new Error('Live connection buffer full');
      socket.destroy();
      notify();
      return;
    }
    queue.push(chunk);
    notify();
  });
  socket.on('end', () => {
    ended = true;
    notify();
  });
  socket.on('close', () => {
    ended = true;
    notify();
  });
  socket.on('error', (e) => {
    failure = e;
    notify();
  });
  try {
    while (true) {
      if (failure) throw failure;
      if (queue.length) {
        const parts: Buffer[] = [];
        let size = 0;
        while (queue.length && size < 65536) {
          const current = queue[0],
            take = Math.min(current.length, 65536 - size);
          parts.push(current.subarray(0, take));
          size += take;
          if (take === current.length) queue.shift();
          else queue[0] = current.subarray(take);
        }
        bytes -= size;
        yield Buffer.concat(parts);
      } else if (ended) return;
      else
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
    }
  } finally {
    socket.destroy();
  }
}

type Config = {
  live?: boolean;
  host: string;
  port: number;
  folder: string;
  context: any;
  archive: Context;
};
type Captured = {
  file: string;
  name: string;
  winner: number;
  ports: number[];
  frames: number;
  startAt: string;
  accepted: boolean | null;
};
type State = {
  config: Config;
  files: Captured[];
  seen: string[];
  id: string;
  submitted?: boolean;
};
export default class Mirroring {
  private state?: State;
  private socket?: net.Socket;
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;
  private running = false;
  private grant: any;
  private abort?: AbortController;
  private renewing = false;
  private issue = '';
  private characters: Array<{ id: number; color: number }> = [];
  constructor(
    private root: string,
    private client: LuckyClient,
    private enqueue: (t: string, s: string, f: SourceFile[]) => Promise<void>,
  ) {}
  async init() {
    try {
      this.state = JSON.parse(
        await readFile(path.join(this.root, 'session.json'), 'utf8'),
      );
    } catch (e: any) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  snapshot() {
    return {
      running: this.running,
      overlayUrl: this.grant?.overlayUrl,
      characters: this.characters,
      error: this.issue,
      session: this.state,
    };
  }
  async save() {
    await mkdir(this.root, { recursive: true });
    const dest = path.join(this.root, 'session.json');
    await writeFile(`${dest}.tmp`, JSON.stringify(this.state), { mode: 0o600 });
    await rename(`${dest}.tmp`, dest);
  }
  async start(config: Config) {
    if (this.running || this.busy)
      throw new Error('Stop the current setup first.');
    if (
      this.state &&
      !this.state.submitted &&
      this.state.files.some((f) => f.accepted !== false)
    )
      throw new Error('Finish the captured set before selecting another set.');
    if (
      !config ||
      !Number.isInteger(config.port) ||
      config.port < 1 ||
      config.port > 65535 ||
      typeof config.host !== 'string' ||
      config.host.length > 253 ||
      !path.isAbsolute(config.folder)
    )
      throw new Error('Choose a folder and a valid relay address.');
    if (
      config.context.players.length !== 2 ||
      new Set(config.context.players.map((p: any) => p.port)).size !== 2 ||
      !config.context.players.every((p: any) => [1, 2, 3, 4].includes(p.port))
    )
      throw new Error('Assign different controller ports.');
    if (![1, 3, 5, 7, 9].includes(config.context.bestOf))
      throw new Error('Choose the set length.');
    this.busy = true;
    try {
      const seen = await readdir(config.folder);
      const grant = config.live
        ? await this.client.api('live-sessions', 'POST', {
            ...config.context,
            ...(this.grant?.expiresAt > Date.now()
              ? { replaceGrant: this.grant.ingestToken }
              : {}),
          })
        : undefined;
      this.state = { config, files: [], seen, id: randomUUID() };
      await this.save();
      this.grant = grant;
      this.run();
    } finally {
      this.busy = false;
    }
  }
  async resume() {
    if (!this.state || this.state.submitted || this.running || this.busy)
      throw new Error('No paused set to resume.');
    this.busy = true;
    try {
      await this.resumeInternal();
    } finally {
      this.busy = false;
    }
  }
  private async resumeInternal() {
    if (!this.state || this.state.submitted)
      throw new Error('No paused set to resume.');
    this.grant = this.state.config.live
      ? await this.client.api('live-sessions', 'POST', {
          ...this.state.config.context,
          ...(this.grant?.expiresAt > Date.now()
            ? { replaceGrant: this.grant.ingestToken }
            : {}),
          priorGames: this.state.files
            .filter((f) => f.accepted)
            .map((f) => (f.winner === 0 ? 'a' : 'b')),
        })
      : undefined;
    this.run();
  }
  private run() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.running = true;
    this.issue = '';
    this.abort = new AbortController();
    const abort = this.abort;
    if (this.grant)
      this.relay().catch((error) => {
        if (this.running && this.abort === abort)
          this.issue =
            error.message === 'Live analytics is busy. Try again shortly.'
              ? error.message
              : 'Live analytics disconnected. Stop and resume after checking the relay.';
      });
    this.timer = setInterval(() => {
      this.renew().catch(() => {
        this.issue = 'Could not renew live analytics. Check your connection.';
      });
      this.scan().catch((e) => {
        this.issue = e.message;
      });
    }, 1500);
  }
  stop() {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.abort?.abort();
    this.socket?.destroy();
    this.socket = undefined;
    this.characters = [];
  }
  private async renew() {
    if (
      !this.grant ||
      this.renewing ||
      !this.running ||
      this.grant.expiresAt - Date.now() > 120000
    )
      return;
    this.renewing = true;
    const current = this.grant;
    try {
      const updated = await this.client.api('live-sessions', 'POST', {
        previousGrant: current.ingestToken,
      });
      if (this.grant !== current || !this.running) return;
      Object.assign(current, updated);
      await fetch(this.grant.ingestUrl, {
        method: 'HEAD',
        headers: { Authorization: `Bearer ${this.grant.ingestToken}` },
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
    } finally {
      this.renewing = false;
    }
  }
  private async relay() {
    const cfg = this.state!.config;
    const epoch = randomUUID(),
      abort = this.abort!;
    const headAbort = new AbortController();
    const cancelHead = () => headAbort.abort();
    abort.signal.addEventListener('abort', cancelHead, { once: true });
    const headTimer = setTimeout(cancelHead, 10000);
    let reset: Response;
    try {
      reset = await fetch(this.grant.ingestUrl, {
        method: 'HEAD',
        headers: {
          Authorization: `Bearer ${this.grant.ingestToken}`,
          'X-Relay-Epoch': epoch,
        },
        signal: headAbort.signal,
        redirect: 'error',
      });
    } finally {
      clearTimeout(headTimer);
      abort.signal.removeEventListener('abort', cancelHead);
    }
    if (reset.status === 429) throw new Error('Live analytics is busy. Try again shortly.');
    if (!reset.ok || abort.signal.aborted)
      throw new Error('Live session unavailable');
    this.socket = net.connect({ host: cfg.host, port: cfg.port });
    this.socket.setNoDelay(true);
    const ports: number[] = (cfg.context?.players || []).map(
      (p: any) => Number(p.port) || 0,
    );
    const charFramer = new EventFramer((event, command) => {
      if (command === 0x36 && event.length >= 0x65 + 4 * 0x24) {
        this.characters = ports.map((port) => {
          const slot = port - 1;
          if (slot < 0 || slot > 3) return { id: -1, color: 0 };
          const base = 0x65 + slot * 0x24;
          return { id: event[base], color: event[base + 3] };
        });
      }
    });
    let seq = 0;
    for await (const bytes of relayChunks(this.socket)) {
      try {
        charFramer.push(bytes);
      } catch {
        // Ignore malformed framing for icon inspection; upstream handles stream integrity.
      }
      if (bytes.length < 4096) await new Promise((r) => setTimeout(r, 50));
      for (let offset = 0; offset < bytes.length; offset += 65536) {
        await this.renew();
        if (abort.signal.aborted) throw new Error('Stopped');
        const chunk = bytes.subarray(offset, offset + 65536);
        let sent = false;
        for (let attempt = 0; attempt < 6 && !sent; attempt++) {
          let response: Response;
          const requestAbort = new AbortController();
          const cancel = () => requestAbort.abort();
          abort.signal.addEventListener('abort', cancel, { once: true });
          const timeout = setTimeout(cancel, 10000);
          try {
            response = await fetch(this.grant.ingestUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${this.grant.ingestToken}`,
                'Content-Type': 'application/octet-stream',
                'X-Sequence': String(seq),
                'X-Relay-Epoch': epoch,
              },
              body: chunk,
              signal: requestAbort.signal,
              redirect: 'error',
            });
          } catch (e) {
            if (abort.signal.aborted) throw e;
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          } finally {
            clearTimeout(timeout);
            abort.signal.removeEventListener('abort', cancel);
          }
          if (response.ok) {
            sent = true;
            seq++;
          } else if (response.status < 500 && response.status !== 429)
            throw new Error('Live session rejected');
          else
            await new Promise((r) =>
              setTimeout(r, Math.min(5000, 500 * 2 ** attempt)),
            );
        }
        if (!sent) throw new Error('Live session disconnected');
      }
    }
  }
  async scan() {
    if (this.busy || !this.running || !this.state) return;
    this.busy = true;
    try {
      const s = this.state,
        cfg = s.config;
      const { replays, invalidReplays = [] } = await getReplaysInDir(
        cfg.folder,
      );
      // A finalized unreadable file must be reviewed, never silently skipped.
      for (const invalid of invalidReplays.filter(
        (r) => !s.seen.includes(r.fileName),
      )) {
        const bytes = await readFile(path.join(cfg.folder, invalid.fileName));
        if (
          bytes.length < 15 ||
          !bytes.readUInt32BE(11) ||
          bytes.length <= 15 + bytes.readUInt32BE(11)
        )
          continue;
        const dir = path.join(this.root, s.id);
        await mkdir(dir, { recursive: true });
        const file = path.join(dir, `${s.files.length + 1}.slp`);
        await writeFile(file, bytes, { mode: 0o600 });
        s.files.push({
          file,
          name: invalid.fileName,
          winner: -1,
          ports: cfg.context.players.map((p: any) => p.port),
          frames: 0,
          startAt: new Date().toISOString(),
          accepted: null,
        });
        s.seen.push(invalid.fileName);
        await this.save();
      }
      const fresh = replays
        .filter((r) => !s.seen.includes(r.fileName))
        .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
      for (const r of fresh) {
        if (
          [0, 1].some(
            (side) =>
              s.files.filter((f) => f.accepted && f.winner === side).length >=
              (cfg.context.bestOf + 1) / 2,
          )
        )
          break;
        const bytes = await readFile(r.filePath);
        if (bytes.length < 15) continue;
        const length = bytes.readUInt32BE(11);
        if (!length || bytes.length <= 15 + length) continue;
        const players = cfg.context.players.map((p: any) =>
          r.players.find(
            (player) =>
              player.port === p.port &&
              (player.playerType === 0 || player.playerType === 1),
          ),
        );
        const winners = players
          .map((p: any, i: number) => (p?.isWinner ? i : -1))
          .filter((i: number) => i >= 0);
        const review =
          r.isTeams ||
          r.invalidReasons.length > 0 ||
          r.lastFrame < 1800 ||
          players.some((p: any) => !p) ||
          winners.length !== 1;
        const dir = path.join(this.root, s.id);
        await mkdir(dir, { recursive: true });
        const file = path.join(dir, `${s.files.length + 1}.slp`);
        await writeFile(file, bytes, { mode: 0o600 });
        s.files.push({
          file,
          name: r.fileName,
          winner: winners[0] ?? -1,
          ports: cfg.context.players.map((p: any) => p.port),
          frames: r.lastFrame,
          startAt: r.startAt.toISOString(),
          accepted: review ? null : true,
        });
        s.seen.push(r.fileName);
        await this.save();
      }
      const accepted = s.files.filter((f) => f.accepted);
      const wins = [0, 1].map(
        (side) => accepted.filter((f) => f.winner === side).length,
      );
      if (
        !s.files.some((f) => f.accepted === null) &&
        Math.max(...wins) >= (cfg.context.bestOf + 1) / 2
      )
        await this.finishInternal();
    } finally {
      this.busy = false;
    }
  }
  async decide(index: number, include: boolean) {
    if (this.busy) throw new Error('Wait for game capture to finish.');
    const file = this.state?.files[index];
    if (!file || file.accepted !== null)
      throw new Error('Game is not awaiting review.');
    if (include && file.winner < 0)
      throw new Error('Assign this game manually in the game list.');
    this.busy = true;
    try {
      file.accepted = include;
      await this.save();
      const s = this.state!;
      const accepted = s.files.filter((f) => f.accepted);
      const wins = [0, 1].map(
        (side) => accepted.filter((f) => f.winner === side).length,
      );
      const complete =
        !s.files.some((f) => f.accepted === null) &&
        Math.max(...wins) >= (s.config.context.bestOf + 1) / 2;
      if (this.running && complete) {
        await this.finishInternal();
      } else if (this.running && s.config.live) {
        this.stop();
        await this.resumeInternal();
      }
    } finally {
      this.busy = false;
    }
  }
  async finish() {
    if (this.busy) throw new Error('Wait for game capture to finish.');
    this.busy = true;
    try {
      await this.finishInternal();
    } finally {
      this.busy = false;
    }
  }
  private async finishInternal() {
    if (!this.state || this.state.submitted)
      throw new Error('No captured set to finish.');
    const s = this.state,
      files = s.files.filter((f) => f.accepted);
    if (!files.length || s.files.some((f) => f.accepted === null))
      throw new Error('Review the captured games first.');
    this.stop();
    const context = structuredClone(s.config.archive),
      scores = [0, 0];
    const slots = (ports: number[]) =>
      s.config.context.players.map((p: any, i: number) => ({
        displayNames: [p.name],
        ports: [ports[i]],
        prefixes: [''],
        pronouns: [''],
        score: scores[i],
      })) as Context['finalScore']['slots'];
    context.scores = files.map((f) => {
      const score = { slots: slots(f.ports) };
      scores[f.winner]++;
      return score;
    });
    context.finalScore = { slots: slots(files.at(-1)!.ports) };
    context.bestOf = s.config.context.bestOf;
    context.startMs = Date.parse(files[0].startAt);
    context.durationMs = files.reduce(
      (n, f) => n + ((f.frames + 124) * 1000) / 60,
      0,
    );
    const sessionDir = path.join(this.root, s.id);
    await mkdir(sessionDir, { recursive: true });
    const contextFile = path.join(sessionDir, 'context.json');
    await writeFile(contextFile, JSON.stringify(context), { mode: 0o600 });
    await this.enqueue(s.config.context.tournament, s.config.context.setId, [
      { name: 'context.json', source: contextFile },
      ...files.map((f, i) => ({ name: `${i + 1}.slp`, source: f.file })),
    ]);
    s.submitted = true;
    await this.save();
  }
}
