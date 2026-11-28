# Lucky Stats Live beta

## Install on Mac

This beta is unsigned and not notarized. It requires macOS 11 or later.
Choose the Apple Silicon download for M-series Macs, or Intel for Intel Macs.
Open the disk image and drag Lucky Stats Live into Applications.

On first launch, macOS may block the app. After attempting to open it, go to
System Settings → Privacy & Security and choose Open Anyway for
Lucky Stats Live. Confirm Open. Only do this for the beta file supplied by Lucky Stats;
compare its SHA-256 with the release checksum file. Do not disable Gatekeeper.

The beta has no automatic updater. To upgrade, quit Lucky Stats Live and replace the app
in Applications. Account settings and unfinished uploads remain in its separate
application-data folder.

## Tournament stream setup

1. Login with Lucky Stats. Link Start.gg in your Lucky Stats account settings,
   or configure your Parry account in Lucky Stats Live.
2. Select your tournament, event, and singles set. Players come from the bracket.
   Keep using your existing scoreboard software; select the same set in Lucky Stats Live.
3. Open Stream setup. Choose the matching local setup and saved game-data folder.
   For live analytics, enable Console Relay in Launcher and turn on Live analytics.
   Lucky Stats Live discovers local settings; a remote setup can use a manual host and port.
4. Confirm controller ports and best-of, then start before Game 1.
5. Open Overlays. Player graphics can use the selected set. Save a design and copy
   its OBS link. Live analytics has a separate stable source for the tournament setup.
6. Completed sets enter the upload queue automatically. Review short or ambiguous
   games when prompted. Select and start each next set. Selecting another set does
   not interrupt the set already capturing. Finish uploads when ready
   to process the tournament collection.

Lucky Stats Live does not update bracket scores automatically. Existing scoreboard apps
and bracket reporting can continue alongside it. Automatic imports from arbitrary
scoreboard apps are not included in this beta; no player-name guessing is performed.

## Personal live play

Open Live play, confirm the detected game-data folder, and start before entering a
game. In Overlays → Live analytics choose Live play, then add its link as an OBS
browser source on the same computer. Suggested size: 850 × 250. Colors, layout and
video delay are editable. Keep Lucky Stats Live open. Unknown players start at 50/50.
Personal games are not uploaded as tournament sets.

## Output and recovery

Player graphics use private account-owned stream sessions and the existing Premium
stream-tool access. Live sources use a local read-only address and follow new games
without replacing the OBS browser source. Keep overlay URLs private.

After a relay interruption, stop and resume the captured set. After restarting the
app, resume the saved set explicitly. The upload queue retains progress and retries
eligible failures. Review any blocked upload before finishing the tournament.

## Beta coverage

The Apple Silicon build is tested on Mac. The Intel build also passes the
packaged workflow checks under Rosetta on Apple Silicon. Automated checks cover both
Start.gg and Parry uploads, restart/retry, set replacement, tournament finish/reopen,
PKCE login, game-data capture, overlay editing and layout. Live inference has also
been tested on the production GPU using timed input from real recorded games.
Physical Wii capture, human-played matchmaking, physical Intel Macs, Windows and Linux still
need tester coverage. The interface is experimental; report your app version, OS,
workflow and visible error when filing an issue. Do not include keys or overlay URLs.
