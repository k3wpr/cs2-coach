# CS2 Coach — Phase 1

A Windows desktop application foundation for a personal Counter-Strike 2 coaching companion.

## Included in Phase 1

- Tauri 2 desktop shell
- React + TypeScript interface
- Minimal professional esports dashboard
- Editable player profile (Premier rating, target rating, main map, role)
- Overview, Sessions, AI Coach, and Settings navigation
- Local-only demonstration data

## Not included yet

This Phase 1 build does **not** capture gameplay, connect to CS2, record match data, or send anything to a cloud AI provider. Those features are planned for later phases and will require explicit configuration and privacy controls.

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

- The profile settings are currently held in application state and reset when the app closes. Persistent SQLite storage is planned for a subsequent foundation update.
- The dashboard's example priorities are illustrative coaching prompts, not analysis of a real match.
- No game files are modified and no game process memory is read.

## Build the Windows installer with GitHub Actions

The repository includes a GitHub Actions workflow at `.github/workflows/build-windows.yml`.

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
The artifact is retained by GitHub for 14 days. This workflow builds the current Phase 1 prototype; it does not add CS2 capture or cloud-AI features.
