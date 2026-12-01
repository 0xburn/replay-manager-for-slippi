import { createServer, Server } from 'http';
import { timingSafeEqual } from 'crypto';
import { readFile } from 'fs/promises';
import path from 'path';

export type OverlaySource = 'personal' | 'stream';
export type CharacterBadge = { id: number; color: number };
export default class OverlayServer {
  private server?: Server;
  private port = 0;
  private cache = new Map<string, { at: number; value: Promise<any> }>();
  constructor(
    private token: string,
    private html: string,
    private current: (source: OverlaySource) => string | undefined,
    private request: typeof fetch = fetch,
    private characters?: (source: OverlaySource) => CharacterBadge[] | undefined,
    private charactersDir?: string,
  ) {}
  async start(preferredPort: number) {
    this.server = createServer(async (req, res) => {
      const json = (status: number, value: unknown) => {
        res.writeHead(status, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        });
        res.end(JSON.stringify(value));
      };
      // Bind loopback and validate Host/Origin against DNS rebinding and cross-site reads.
      if (
        req.headers.host !== `127.0.0.1:${this.port}` ||
        (req.headers.origin &&
          req.headers.origin !== `http://127.0.0.1:${this.port}`)
      )
        return json(403, { error: 'forbidden' });
      if (req.method !== 'GET')
        return json(405, { error: 'method_not_allowed' });
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/overlay') {
        res.writeHead(200, {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' https://luckystats.gg",
        });
        return res.end(this.html);
      }
      const iconMatch = /^\/icons\/(\d{1,2})\/(\d{1,2})\.png$/.exec(
        url.pathname,
      );
      if (iconMatch && this.charactersDir) {
        const [, charId, colorId] = iconMatch;
        for (const color of [colorId, '0']) {
          try {
            const img = await readFile(
              path.join(this.charactersDir, charId, color, 'stock.png'),
            );
            res.writeHead(200, {
              'Content-Type': 'image/png',
              'Cache-Control': 'public, max-age=86400',
              'Referrer-Policy': 'no-referrer',
            });
            return res.end(img);
          } catch {
            // Try default costume 0
          }
        }
        return json(404, { error: 'not_found' });
      }
      const match = /^\/v1\/sessions\/(personal|stream)\/snapshot$/.exec(
        url.pathname,
      );
      if (!match) return json(404, { error: 'not_found' });
      const supplied = req.headers.authorization?.replace(/^Bearer /, '') || '';
      if (
        Buffer.byteLength(supplied) !== Buffer.byteLength(this.token) ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(this.token))
      )
        return json(401, { error: 'invalid_credentials' });
      const source = match[1] as OverlaySource;
      const active = this.current(source);
      if (!active)
        return json(200, {
          status: 'waiting',
          generatedAt: Date.now(),
          frame: 0,
          probabilityA: 0.5,
          context: { players: [{ name: 'Player 1' }, { name: 'Player 2' }] },
        });
      try {
        const target = new URL(active);
        if (
          target.origin !== 'https://luckystats.gg' ||
          target.pathname !== '/api/live-game/overlay'
        )
          throw Error();
        const [id, readToken] = target.hash.slice(1).split('/');
        if (
          !/^[a-f0-9-]{36}$/.test(id) ||
          !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(readToken)
        )
          throw Error();
        const cacheKey = source + ':' + id;
        let entry = this.cache.get(cacheKey);
        if (!entry || Date.now() - entry.at > 400) {
          // Coalesce multiple OBS widgets. Keep only one latest game per source.
          for (const key of this.cache.keys())
            if (key.startsWith(source + ':')) this.cache.delete(key);
          const value = this.request(
            `https://luckystats.gg/api/live-game/v1/sessions/${id}/snapshot`,
            {
              headers: { Authorization: 'Bearer ' + readToken },
              signal: AbortSignal.timeout(10000),
              redirect: 'error',
              cache: 'no-store',
            },
          )
            .then(async (response) => {
              if (!response.ok) throw Error();
              return response.json();
            })
            .catch((err) => {
              if (this.cache.get(cacheKey)?.value === value)
                this.cache.delete(cacheKey);
              throw err;
            });
          entry = { at: Date.now(), value };
          this.cache.set(cacheKey, entry);
        }
        const data = await entry.value;
        // A game/account switch while the request was in flight must not show old players.
        if (active !== this.current(source))
          return json(200, {
            status: 'waiting',
            generatedAt: Date.now(),
            frame: 0,
          });
        const chars = this.characters?.(source);
        return json(
          200,
          chars && chars.length === 2 ? { ...data, characters: chars } : data,
        );
      } catch {
        return json(503, { error: 'live_analytics_unavailable' });
      }
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(preferredPort, '127.0.0.1', () => {
        this.server!.removeListener('error', reject);
        resolve();
      });
    });
    this.port = (this.server.address() as { port: number }).port;
    return this.port;
  }
  url(source: OverlaySource) {
    return this.port
      ? `http://127.0.0.1:${this.port}/overlay#${source}/${this.token}`
      : undefined;
  }
  close() {
    this.server?.closeAllConnections();
    this.server?.close();
    this.cache.clear();
  }
}
