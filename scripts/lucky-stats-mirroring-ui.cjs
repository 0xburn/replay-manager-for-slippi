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
  const root = path.join(profile, 'lucky-stats-mirroring');
  await fs.mkdir(root);
  await fs.writeFile(
    path.join(root, 'session.json'),
    JSON.stringify({
      id: 'fixture',
      config: {
        live: false,
        folder: profile,
        host: '127.0.0.1',
        port: 53741,
        context: {
          tournament: 'tournament/test',
          setId: '123',
          setupId: 'stream',
          bestOf: 3,
          players: [
            { id: '1', name: 'Long Player Name With Sponsor', port: 1 },
            { id: '2', name: 'Second Player', port: 4 },
          ],
        },
        archive: {},
      },
      files: [
        {
          file: 'fixture.slp',
          name: 'Short game.slp',
          winner: 0,
          accepted: null,
        },
      ],
      seen: [],
    }),
  );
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
    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        global.__loginURL = url;
      };
      global.fetch = async (url) =>
        new Response(
          JSON.stringify(
            String(url).endsWith('/desktop/token')
              ? {
                  token_type: 'Bearer',
                  access_token: `l7u_${'a'.repeat(64)}`,
                  scope:
                    'game-data:upload game-data:status live:stream startgg:manage',
                }
              : String(url).endsWith('/companion/connection')
              ? { startgg: { connected: false, available: true, handle: null } }
              : String(url).endsWith('/companion/overlays')
              ? { templates: [] }
              : { workflow: 'per_set_until_tournament_finished' },
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
    });
    let page;
    for (let i = 0; i < 100; i++) {
      page = app.windows().find((w) => w.url().endsWith('/index.html'));
      if (page) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(page, 'Main window opened');
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => console.error(e.message));
    console.log({ page: page.url() });
    await page
      .getByRole('button', { name: 'Login with Lucky Stats', exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole('heading', { name: 'Game library', exact: true })
        .count(),
      0,
    );
    await page.screenshot({ path: '/tmp/l7-live-shots/companion-login.png' });
    await page
      .getByRole('button', { name: 'Login with Lucky Stats', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Cancel login', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Login with Lucky Stats', exact: true })
      .click();
    const login = new URL(await app.evaluate(() => global.__loginURL));
    assert.equal(login.searchParams.get('client_id'), 'lucky-stats-companion');
    assert.equal(login.searchParams.get('code_challenge_method'), 'S256');
    const callback = new URL(login.searchParams.get('redirect_uri'));
    callback.searchParams.set('state', login.searchParams.get('state'));
    callback.searchParams.set('code', 'b'.repeat(64));
    assert.equal((await fetch(callback)).status, 200);
    await page.waitForTimeout(1500);
    console.log({
      loginStatus: await page.evaluate(() => window.electron.luckyStatus()),
    });

    // 1. Live Play (default landing workspace)
    await page
      .getByRole('heading', { name: 'Live play', exact: true })
      .waitFor();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [folder],
      });
    }, profile);
    const liveView = page.locator('[data-companion-live-play]');
    await liveView
      .getByRole('button', { name: 'Choose game-data folder', exact: true })
      .click();
    await liveView
      .getByRole('button', { name: 'Start live play', exact: true })
      .click();
    assert.equal(
      (await page.evaluate(() => window.electron.luckyLiveStatus())).error,
      '',
    );
    await liveView
      .getByText('Waiting for your next game', { exact: true })
      .waitFor();
    await page.screenshot({ path: '/tmp/l7-live-shots/companion-live-play.png' });
    await liveView
      .getByRole('button', { name: 'Stop live play', exact: true })
      .click();
    await liveView.getByText('Stopped', { exact: true }).first().waitFor();

    // 2. Stream workspace (with integrated bracket & game review)
    const nav = page.locator('nav[aria-label="Lucky Stats Live tools"]');
    await nav.getByRole('button', { name: /Stream/ }).click();
    await page
      .getByRole('heading', { name: 'Stream setup', exact: true })
      .waitFor();
    for (const width of [1280, 938]) {
      const win = await app.browserWindow(page);
      await win.evaluate((w, width) => w.setSize(width, 900), width);
      await page.waitForTimeout(300);
      const streamView = page.locator('[data-companion-stream]');
      assert.ok(
        await streamView
          .getByRole('button', { name: 'Include', exact: true })
          .isVisible(),
      );
      const bounds = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        background: getComputedStyle(document.body).backgroundColor,
        logo: document.querySelector('img[alt="Lucky Stats"]').naturalWidth,
      }));
      assert.equal(bounds.overflow, false);
      assert.equal(bounds.background, 'rgb(8, 9, 13)');
      assert.ok(bounds.logo > 0);
      await page.screenshot({
        path: `/tmp/l7-live-shots/companion-stream-${width}.png`,
      });
      console.log({ streamWidth: width, ...bounds });
    }
    await page.getByRole('button', { name: 'Exclude', exact: true }).click();
    await page.getByText('Excluded', { exact: true }).waitFor();
    const snapshot = await page.evaluate(() =>
      window.electron.luckyMirrorStatus(),
    );
    assert.equal(snapshot.session.files[0].accepted, false);

    // 3. Uploads workspace
    await nav.getByRole('button', { name: /Uploads/ }).click();
    await page.getByRole('heading', { name: 'Uploads', exact: true }).waitFor();
    await page.getByText('Automatic uploads on', { exact: true }).waitFor();
    await page.screenshot({ path: '/tmp/l7-live-shots/companion-uploads.png' });

    // 4. Reporter workspace (1280 & 938)
    await nav.getByRole('button', { name: 'Reporter', exact: true }).click();
    for (const width of [1280, 938]) {
      const win = await app.browserWindow(page);
      await win.evaluate((window, width) => window.setSize(width, 900), width);
      await page.waitForTimeout(250);
      await page
        .getByRole('heading', { name: 'Game library', exact: true })
        .waitFor();
      const layout = await page.evaluate(() => {
        const header = document.querySelector('[data-companion-header]');
        const toolbar = document.querySelector('[data-companion-toolbar]');
        const library = document.querySelector('[data-companion-library]');
        const navEl = document.querySelector(
          'nav[aria-label="Lucky Stats Live tools"]',
        );
        const settings = document.querySelector(
          'button[aria-label="Settings"]',
        );
        return {
          background: getComputedStyle(document.body).backgroundColor,
          overflow: document.documentElement.scrollWidth > innerWidth,
          gap:
            toolbar.getBoundingClientRect().top -
            header.getBoundingClientRect().bottom,
          controlsGap:
            settings.getBoundingClientRect().left -
            navEl.getBoundingClientRect().right,
          panel: getComputedStyle(library).backgroundColor,
          logo: document.querySelector('img[alt="Lucky Stats"]').naturalWidth,
        };
      });
      assert.equal(layout.background, 'rgb(8, 9, 13)');
      assert.equal(layout.panel, 'rgb(15, 17, 23)');
      assert.equal(layout.overflow, false);
      assert.ok(layout.gap >= 8);
      assert.ok(layout.controlsGap >= 8);
      assert.ok(layout.logo > 0);
      await page.screenshot({
        path: `/tmp/l7-live-shots/companion-reporter-${width}.png`,
      });
      console.log({ reporterWidth: width, ...layout });
    }

    // 5. Walkthrough dismiss & error handling
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('getStartggTournament');
      ipcMain.handle('getStartggTournament', async () => {
        throw new Error(
          'Connect Start.gg in your Lucky Stats account settings, then try again.',
        );
      });
    });
    await page.evaluate(async () => {
      await window.electron.setMode('start.gg');
      await window.electron.setGuidedMode(true);
    });
    await page.reload();
    const tournament = page.getByRole('dialog');
    await tournament.getByLabel('Tournament Slug').fill('fullhouse');
    await tournament
      .getByRole('button', { name: 'Load tournament', exact: true })
      .click();
    await tournament
      .getByRole('alert')
      .filter({ hasText: 'Connect Start.gg' })
      .waitFor();
    assert.equal(await page.getByRole('dialog').count(), 1);
    await tournament
      .getByRole('button', { name: 'Close', exact: true })
      .click();
    await page.waitForFunction(
      async () => !(await window.electron.getGuidedMode()),
    );
    assert.equal(await page.getByRole('dialog').count(), 0);
    for (const dismiss of ['Escape', 'backdrop']) {
      await page.evaluate(() => window.electron.setGuidedMode(true));
      await page.reload();
      await page.getByRole('dialog').getByLabel('Tournament Slug').waitFor();
      if (dismiss === 'Escape') await page.keyboard.press('Escape');
      else
        await page
          .locator('.MuiDialog-container')
          .click({ position: { x: 8, y: 8 } });
      await page.waitForFunction(
        async () => !(await window.electron.getGuidedMode()),
      );
    }

    // 6. Settings dialog on short window
    const mainWindow = await app.browserWindow(page);
    await mainWindow.evaluate((win) => win.setSize(938, 560));
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const settingsDialog = page.getByRole('dialog');
    await settingsDialog
      .getByText(
        'Lucky Stats Live ' + require('../release/app/package.json').version,
        { exact: true },
      )
      .waitFor();
    await settingsDialog
      .getByText(
        'Connect Start.gg in your Lucky Stats account to manage tournaments.',
        { exact: true },
      )
      .waitFor();
    assert.equal(
      await page.getByLabel('start.gg API key (Keep it private!)').count(),
      0,
    );
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector('.MuiDialog-container'))
          .opacity === '1',
    );
    const settingsBounds = await settingsDialog.evaluate((el) => ({
      top: el.getBoundingClientRect().top,
      bottom: el.getBoundingClientRect().bottom,
      height: innerHeight,
      background: getComputedStyle(el).backgroundColor,
      overflow: el.scrollWidth > el.clientWidth,
    }));
    assert.ok(
      settingsBounds.top >= 0 && settingsBounds.bottom <= settingsBounds.height,
    );
    assert.equal(settingsBounds.background, 'rgb(15, 17, 23)');
    assert.equal(settingsBounds.overflow, false);
    await settingsDialog.screenshot({
      path: '/tmp/l7-live-shots/companion-settings.png',
    });
    const settingsBody = settingsDialog.locator('.MuiDialogContent-root');
    await settingsBody.hover();
    await page.mouse.wheel(0, 800);
    await page.waitForFunction(
      () => document.querySelector('.MuiDialogContent-root').scrollTop > 0,
    );
    await settingsDialog
      .getByRole('button', { name: 'Close', exact: true })
      .click();

    if (process.env.LIVE_GAME_NETPLAY_FILE) {
      const games = path.join(profile, 'games');
      await fs.mkdir(games);
      await fs.copyFile(
        process.env.LIVE_GAME_NETPLAY_FILE,
        path.join(games, 'game.slp'),
      );
      await app.evaluate(({ dialog }, folder) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [folder],
        });
      }, games);
      await mainWindow.evaluate((win) => win.setSize(1280, 900));
      await nav.getByRole('button', { name: 'Reporter', exact: true }).click();
      await page
        .locator('[data-companion-library]')
        .getByRole('button', { name: 'Choose game-data folder', exact: true })
        .click();
      await page.getByText('1 game', { exact: true }).waitFor();
      await page.screenshot({
        path: '/tmp/l7-live-shots/companion-library.png',
      });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }

    const identity = await app.evaluate(({ app }) => ({
      name: app.getName(),
      version: app.getVersion(),
    }));
    console.log({ identity, uiOverhaulChecks: 'ALL PASSED' });
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
