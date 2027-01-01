# Windows installer and updates

**Assumption:** "Visual Studio" is taken to mean Visual Studio / VS Code as the editor used to modify and rebuild the app. The project is Electron + vanilla JS, so there is no .sln; VS Code tasks and npm scripts are used (Visual Studio can open the folder via *File > Open > Folder*).

## Installer
`dist\Olivia-Setup-<version>.exe` (NSIS, Windows 10/11 x64). Electron is bundled, so no prerequisites. The user chooses the install folder, and desktop and Start menu shortcuts are created. Per-user install (no admin needed). No secrets or signing keys are used (unsigned, so SmartScreen may warn: "More info > Run anyway").

User data (localStorage in `%APPDATA%\Olivia`) is **kept** on upgrade and on uninstall (`deleteAppDataOnUninstall: false`). Installing a newer version over an old one keeps all data.

## Update workflow
1. Edit code (VS Code: open the folder; Ctrl+Shift+B runs *Olivia: build installer*).
2. Bump `version` in `package.json` (e.g. 3.0.1).
3. `npm install` once, then `npm run dist` -> `dist\Olivia-Setup-3.0.1.exe`.
4. Run the new installer over the old one (same app id `com.olivia.pharmacy`); data stays.

Tasks (`.vscode/tasks.json`): run in Electron, build installer, install deps, web server on :8000.

## Optional auto-update (off by default)
Uses `electron-updater` with GitHub Releases (`ahmedneama98-bot/olivia_ahmed1`, public releases need no token). To enable on a PC: set env `OLIVIA_UPDATES=1`, or create an empty file `enable-updates` in `%APPDATA%\Olivia`. To publish: bump version, `npm run dist`, create a GitHub Release tagged `v<version>` and upload `Olivia-Setup-<version>.exe`, its `.blockmap` and `latest.yml`. Installed apps with updates enabled download it and install on exit. Not tested against a real release here.
