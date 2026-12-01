const { _electron } = require('playwright');
const fs = require('node:fs/promises'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict');
(async () => {
  await fs.mkdir('/tmp/l7-live-shots', { recursive: true });
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'mirror-ui-'));
  await fs.writeFile(
    path.join(profile, 'config.json'),
    JSON.stringify({
      mode: 'manual',
      guidedMode: false,
      useLAN: false,
      manualNames: ['Player One', 'Player Two'],
    }),
  );
  await fs.writeFile(
    path.join(profile, 'lucky-stats-local-overlay.json'),
    JSON.stringify({ port: 0 }),
  );
  await fs.writeFile(
    path.join(profile, 'lucky-stats-overlays.json'),
    JSON.stringify({ sessionId: '11111111-1111-1111-1111-111111111111' }),
  );
  const { build } = require(
    path.join(
      process.env.L7_STATS_ROOT || path.resolve('../l7stats'),
      'node_modules/esbuild',
    ),
  );
  const renderFile = path.join(profile, 'render.cjs');
  await build({
    entryPoints: [
      path.join(
        process.env.L7_STATS_ROOT || path.resolve('../l7stats'),
        'lib/stream-template-render.ts',
      ),
    ],
    outfile: renderFile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
  });
  const { renderStreamTemplate } = require(renderFile);
  const fixtureSession = {
    id: '11111111-1111-1111-1111-111111111111',
    overlayKey: 'a'.repeat(64),
    updatedAt: new Date().toISOString(),
  };
  let templates = [];
  const calls = [];
  const http = require('node:http');
  const fixture = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks));
    calls.push(body.action);
    let response = {};
    if (body.action === 'list') response = { templates };
    else if (['status', 'clear', 'touch', 'sync'].includes(body.action))
      response = { session: fixtureSession };
    else if (body.action === 'preview')
      response = {
        document: renderStreamTemplate(body.design, {
          tournament: { name: 'Saturday Singles' },
          players: {
            left: {
              gamerTag: 'Long Player Name With Sponsor',
              characterName: 'Fox',
              elo: 1824,
              luckyRank: { rank: 42 },
              primaryRegion: 'New England',
            },
            right: {
              gamerTag: 'Nova',
              characterName: 'Marth',
              elo: 1790,
              luckyRank: { rank: 61 },
              primaryRegion: 'Tristate',
            },
          },
          h2h: { player1Wins: 4, player2Wins: 3, totalSets: 7 },
        }),
        sampleData: true,
      };
    else if (body.action === 'save') {
      const template = {
        ...body.design,
        id: body.id || require('node:crypto').randomUUID(),
        deletedAt: null,
      };
      templates = [template, ...templates.filter((t) => t.id !== template.id)];
      response = { template };
    } else if (body.action === 'delete') {
      const template = {
        ...templates.find((t) => t.id === body.id),
        deletedAt: 'now',
      };
      templates = templates.map((t) => (t.id === body.id ? template : t));
      response = { template };
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(response));
  });
  await new Promise((r) => fixture.listen(0, '127.0.0.1', r));
  const fixtureOrigin = 'http://127.0.0.1:' + fixture.address().port;
  delete process.env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath:
      process.env.ELECTRON_APP ||
      path.resolve(
        'release/build/mac-arm64/Lucky Stats Live.app/Contents/MacOS/Lucky Stats Live',
      ),
    args: [`--user-data-dir=${profile}`],
    timeout: 60000,
  });
  try {
    await app.evaluate(({ shell }, fixtureOrigin) => {
      const originalFetch = global.fetch;
      global.__fixtureOrigin = fixtureOrigin;
      shell.openExternal = async (url) => {
        global.__loginURL = url;
      };
      global.fetch = async (url, init) =>
        String(url).endsWith('/companion/overlays')
          ? originalFetch(global.__fixtureOrigin, init)
          : new Response(
              JSON.stringify(
                String(url).endsWith('/desktop/token')
                  ? {
                      token_type: 'Bearer',
                      access_token: `l7u_${'a'.repeat(64)}`,
                      scope:
                        'game-data:upload game-data:status live:stream startgg:manage',
                    }
                  : String(url).endsWith('/companion/connection')
                  ? {
                      startgg: {
                        connected: false,
                        available: true,
                        handle: null,
                      },
                    }
                  : { workflow: 'per_set_until_tournament_finished' },
              ),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
    }, fixtureOrigin);
    let page;
    for (let i = 0; i < 100; i++) {
      page = app.windows().find((w) => w.url().endsWith('/index.html'));
      if (page) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(page, 'Main window opened');
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => console.error(e.message));
    await page
      .getByRole('button', { name: 'Login with Lucky Stats', exact: true })
      .click();
    const login = new URL(await app.evaluate(() => global.__loginURL));
    const callback = new URL(login.searchParams.get('redirect_uri'));
    callback.searchParams.set('state', login.searchParams.get('state'));
    callback.searchParams.set('code', 'b'.repeat(64));
    assert.equal((await fetch(callback)).status, 200);
    await page.waitForTimeout(1500);
    await page.evaluate(() =>
      window.electron.luckyOverlayAction({ action: 'sync', context: {} }),
    );

    const nav = page.locator('nav[aria-label="Lucky Stats Live tools"]');
    await nav.getByRole('button', { name: 'Overlays', exact: true }).click();
    const workspace = page.locator('[data-companion-overlays]');
    await workspace.waitFor();

    // Live analytics tab (default sub-tab) - two independent transparent components
    const winRateCard = workspace.locator('[data-live-component="win-rate"]');
    const advantageCard = workspace.locator('[data-live-component="advantage"]');
    await winRateCard
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    const winRateLink = new URL(
      await app.evaluate(({ clipboard }) => clipboard.readText()),
    );
    assert.equal(winRateLink.hostname, '127.0.0.1');
    assert.equal(winRateLink.searchParams.get('layout'), 'win-chance');
    assert.equal(winRateLink.searchParams.get('opacity'), '0');

    await advantageCard
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    const advantageLink = new URL(
      await app.evaluate(({ clipboard }) => clipboard.readText()),
    );
    assert.equal(advantageLink.hostname, '127.0.0.1');
    assert.equal(advantageLink.searchParams.get('layout'), 'advantage');
    assert.equal(advantageLink.searchParams.get('opacity'), '0');

    const winRateFrame = page.frameLocator(
      'iframe[title="Win rate overlay preview"]',
    );
    const advantageFrame = page.frameLocator(
      'iframe[title="Advantage overlay preview"]',
    );
    await winRateFrame
      .getByText('Waiting for game data', { exact: true })
      .waitFor();
    await winRateFrame.locator('body[data-transparent="true"]').waitFor();
    await advantageFrame.locator('body[data-layout="advantage"]').waitFor();
    await advantageFrame.locator('.adv-thumb').waitFor();
    assert.equal(
      await winRateFrame.getByText('Experimental', { exact: false }).count(),
      0,
    );
    assert.equal(
      await advantageFrame.getByText('Experimental', { exact: false }).count(),
      0,
    );
    assert.equal(
      await advantageFrame.getByText('stocks', { exact: false }).count(),
      0,
    );

    // Independent sizing & orientation on Advantage component
    await advantageCard.getByLabel('Orientation', { exact: true }).click();
    await page.getByRole('option', { name: 'Vertical', exact: true }).click();
    await advantageFrame.locator('body[data-orientation="vertical"]').waitFor();
    await advantageCard
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    assert.equal(
      new URL(
        await app.evaluate(({ clipboard }) => clipboard.readText()),
      ).searchParams.get('orientation'),
      'vertical',
    );
    await advantageCard.getByLabel('Orientation', { exact: true }).click();
    await page.getByRole('option', { name: 'Horizontal', exact: true }).click();
    await advantageCard.getByRole('button', { name: 'S', exact: true }).click();
    await advantageCard
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    assert.equal(
      new URL(
        await app.evaluate(({ clipboard }) => clipboard.readText()),
      ).searchParams.get('scale'),
      '0.75',
    );
    await advantageCard.getByRole('button', { name: 'M', exact: true }).click();

    await workspace.getByLabel('Video delay (seconds)', { exact: true }).fill('');
    assert.equal(
      await winRateCard
        .getByRole('button', { name: 'Copy OBS link', exact: true })
        .isEnabled(),
      false,
    );
    assert.equal(
      await advantageCard
        .getByRole('button', { name: 'Copy OBS link', exact: true })
        .isEnabled(),
      false,
    );
    await workspace.getByLabel('Video delay (seconds)', { exact: true }).fill('2');
    await winRateCard
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    assert.equal(
      new URL(
        await app.evaluate(({ clipboard }) => clipboard.readText()),
      ).searchParams.get('delayMs'),
      '2000',
    );
    await page.screenshot({
      path: '/tmp/l7-live-shots/companion-overlays-live.png',
    });

    // Player graphics tab
    await workspace
      .getByRole('tab', { name: 'Player graphics', exact: true })
      .click();
    await workspace.getByText('Sample data', { exact: false }).waitFor();
    await page
      .frameLocator('iframe[title="Overlay preview"]')
      .locator('.graphic')
      .waitFor();
    for (const [label, preset] of [
      ['Player card', 'player'],
      ['Matchup', 'matchup'],
      ['Stat badge', 'badge'],
      ['Head to head', 'head-to-head'],
    ]) {
      await workspace.getByLabel('Style', { exact: true }).click();
      await page.getByRole('option', { name: label, exact: true }).click();
      await page
        .frameLocator('iframe[title="Overlay preview"]')
        .locator('.graphic.' + preset)
        .waitFor();
      await page.waitForTimeout(500);
      const frame = page.frames().find((f) => f.url() === 'about:srcdoc');
      const dimensions = await frame.evaluate(() => ({
        bodyWidth: document.body.scrollWidth,
        windowWidth: innerWidth,
        bodyHeight: document.body.scrollHeight,
        windowHeight: innerHeight,
      }));
      assert.ok(dimensions.bodyWidth <= dimensions.windowWidth);
      assert.ok(dimensions.bodyHeight <= dimensions.windowHeight);
    }
    await workspace.getByRole('button', { name: 'Violet', exact: true }).click();
    await workspace
      .getByLabel('Design name', { exact: true })
      .fill('Beta graphic');
    await workspace
      .getByRole('button', { name: 'Save design', exact: true })
      .click();
    await workspace
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    const first = await app.evaluate(({ clipboard }) => clipboard.readText());
    assert.ok(first.startsWith('https://luckystats.gg/stream/overlay/custom/'));
    await workspace.getByRole('button', { name: 'Emerald', exact: true }).click();
    assert.equal(
      await workspace
        .getByRole('button', { name: 'Copy OBS link', exact: true })
        .isEnabled(),
      false,
    );
    await workspace
      .getByRole('button', { name: 'Save design', exact: true })
      .click();
    await workspace
      .getByRole('button', { name: 'Copy OBS link', exact: true })
      .click();
    assert.equal(
      await app.evaluate(({ clipboard }) => clipboard.readText()),
      first,
    );
    await page.screenshot({
      path: '/tmp/l7-live-shots/companion-overlays-profiles.png',
    });

    for (const [width, height] of [
      [1280, 900],
      [938, 650],
    ]) {
      const win = await app.browserWindow(page);
      await win.evaluate((w, size) => w.setSize(...size), [width, height]);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert.equal(overflow, false);
    }
    assert.ok(calls.includes('save') && calls.includes('preview'));
    console.log(
      'PASS: full-page overlays workspace, live analytics, four presets, theme edits, stable OBS links, responsive layout.',
    );
  } finally {
    await app.close();
    fixture.closeAllConnections();
    await new Promise((r) => fixture.close(r));
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
