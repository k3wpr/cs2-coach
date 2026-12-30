# CS2 Coach — Phase 4

A Windows desktop application foundation for a personal Counter-Strike 2 coaching companion.

## Included in Phase 1

- Tauri 2 desktop shell
- React + TypeScript interface
- Animated interface whose colour follows your Premier rating tier
- Looping animation pauses when the app is in the background
- Editable player profile (Premier rating, target rating, main map, role)
- Overview, Rating, Journal, AI Coach, and Settings pages
- Premier rating history with a progress chart and goal
- Round-end journal with quick tags and notes
- Entries saved on this PC (no cloud)

## Live tracking (Phase 3)

The Live page uses CS2's Game State Integration. **Connect CS2** writes `gamestate_integration_cs2coach.cfg` to the game's `cfg` folder. CS2 reads it at launch and sends your own match data to `127.0.0.1:31982`, on this PC only, with a private key the app checks.

- Competitive rounds are logged with side, result, kills, and time of death. Other modes are ignored.
- CS2 does not send your Premier rating, so the app asks for it when a match ends.
- **Disconnect CS2** removes the file.
- Watching a demo of your own match while the app is open can log it again. Delete it under Tracked matches.

## AI coach (Phase 4)

Needs a Claude API key, saved in Windows Credential Manager. The model is `claude-sonnet-5-6`, set in `src-tauri/src/coach.rs`.

- **Ranked matches:** the coach is silent and sends nothing until the match ends. Afterwards, **Review this match** writes a review from your stats, plus screenshots if you turned them on for ranked.
- **Practice against bots:** turn on the practice switch on the Live page before the match. The app captures CS2 every 1.5 seconds, keeps up to 6 pictures a round, and shows a tip after each round. The switch turns off when the match ends.
- Pictures are taken only while CS2 is the window in front, stay in memory, and are never written to disk. The app does not open the CS2 process.
- CS2 does not tell the app whether a match is ranked, so the practice switch decides.

## Not included yet

This build does not record video.

## Requirements on Windows

1. Install Node.js LTS.
2. Install Rust using rustup.
3. Install Microsoft C++ Build Tools (Visual Studio Build Tools, Desktop development with C++).
4. Install the WebView2 Runtime if it is not already present.
5. Follow the Tauri Windows prerequisites: https://v2.tauri.app/start/prerequisites/

## Run in development

Open PowerShell in this project folder:

```powershell
npm install
npm run tauri dev
```

## Build Windows installers

```powershell
npm install
npm run tauri build
```

Installers are generated under:

`src-tauri/target/release/bundle/`

## Notes

- Data is stored in the app's local web storage on this PC. There is no backup or export yet.
- Ratings are typed in by hand. Rounds can be typed in or tracked live. The dashboard focus list counts the tags you pick.
- No game files are modified and no game process memory is read.

## Build the Windows installer with GitHub Actions

The repository includes a GitHub Actions workflow at `.github/workflows/main.yml`.

1. Create a new repository on GitHub (a private repository is fine).
2. Extract this project ZIP on your PC.
3. Open PowerShell in the extracted `cs2-coach-phase1` folder and run:

   ```powershell
   git init
   git add .
   git commit -m "Add CS2 Coach desktop app"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
   git push -u origin main
   ```

4. On GitHub, open the repository's **Actions** tab and select **Build CS2 Coach for Windows**.
5. Wait for the workflow to finish successfully. Open the completed run and download the **CS2-Coach-Windows-Installers** artifact.
6. Extract that artifact. The NSIS `.exe` installer (and MSI, if produced) will be inside.

You can also start a build manually from **Actions → Build CS2 Coach for Windows → Run workflow**.
The artifact is retained by GitHub for 14 days. This workflow builds the current prototype; it does not add CS2 capture or cloud-AI features.
