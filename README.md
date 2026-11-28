# Lucky Stats Live

A standalone tournament reporting and live analytics app, built on Replay Reporter.
All new automatic capture, reporting automation, live analytics, and personal live-play
logic belongs in this standalone app. The existing Reporter upload PR stays untouched.

The interface uses Lucky Stats branding, dark surfaces, emerald controls, and a shared
theme across the library, tournament tools, account connection, and live dialogs.
Run `node scripts/lucky-stats-mirroring-ui.cjs` against the packaged app to verify
header spacing, dark surfaces, dialog scrolling, and workflow controls. Set
`LIVE_GAME_NETPLAY_FILE` to include a populated-library check with a local game file.

- Start with **Login with Lucky Stats**, using the existing browser PKCE flow.
- Start.gg uses your connected Lucky Stats account; link or reconnect it in account settings.
- Select Start.gg or Parry sets and use the existing reporting workflow.
- Use **Stream setup** for automatic game-data capture and uploads.
- Enable live analytics to connect to Launcher’s Console Relay at its displayed port.
- Use **Live play** for Mac Unranked/Direct Connect games saved by Dolphin.
- Use **Overlays** for player cards, matchup graphics, stat badges, head-to-head records, and live analytics. Customize colors, stats, opacity, corners, and layout.
- Copy a live OBS link once. The local source follows new games while Lucky Stats Live stays open on the streaming computer.

This development build has its own application ID (`gg.luckystats.companion`), settings,
protocol (`lucky-stats-companion:`), and API app ID (`lucky-stats-companion`). It does not
replace Replay Reporter or use its release updater. Its hosted live service and app
registration are active through `luckystats.gg`. Personal live play starts at
50/50 without verified player ratings. The companion does not upload personal games
as tournament sets.

Build with Node 22: `npm ci`, `npm run build`, then
`CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac --arm64 --dir --publish never`.
The Mac beta is unsigned. See [beta installation and testing](BETA.md). Signing and
notarization are planned for a later release; automatic updating is not enabled.

Based on Nicolet’s [Replay Reporter](https://github.com/jmlee337/replay-manager-for-slippi),
under its [MIT license](LICENSE). Original attribution is preserved. This app is an
independent Lucky Stats project, not an endorsed upstream release.

The service, API contract, GPU parity gate, metrics, tests and rollout instructions
are in the main Lucky Stats repository at `deploy/live-game/README.md`.

The original project documentation is preserved in [docs/upstream-README.md](docs/upstream-README.md).

The desktop holds only its own protected app credential. Start.gg OAuth tokens stay
on Lucky Stats; the server accepts named tournament operations and performs them
for the signed-in user. Reporting writes are never automatically retried. The
walkthrough and tournament dialogs support Close, Escape and backdrop dismissal.
