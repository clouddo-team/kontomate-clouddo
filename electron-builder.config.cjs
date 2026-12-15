// Installers for Windows, macOS and Linux (npm run package). The app is packaged from release/app, which
// scripts/package-desktop.mjs fills with the built files and only the runtime dependencies (PGlite, electron-updater);
// everything else is already bundled into dist/ and dist-electron/.
// Unsigned for now: Windows shows SmartScreen ("More info → Run anyway"), macOS needs right-click → Open, and macOS
// can't update itself (electron/updater.ts only tells about a new version there).
/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId: "com.hadesflow.kontomate",
  productName: "KontoMate",
  copyright: "Copyright © 2026 HadesFlow. MIT License.",
  directories: { app: "release/app", output: "release/out", buildResources: "build-resources" },
  files: ["dist/**", "dist-electron/**", "!**/*.map", "package.json", "node_modules/**"],
  // Plain Node runs the MCP bridge (AI apps start it), and it can't read inside app.asar; PGlite loads its WebAssembly
  // files from disk.
  asarUnpack: ["dist-electron/mcp.mjs", "node_modules/@electric-sql/pglite/**"],
  artifactName: "KontoMate-${version}-${os}-${arch}.${ext}",
  publish: [{ provider: "github", owner: "hadesflow-ai", repo: "kontomate", releaseType: "draft" }],
  win: { target: [{ target: "nsis", arch: ["x64"] }] },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    // Uninstalling keeps the data folder: removing it is the user's choice (Settings → Your data).
    deleteAppDataOnUninstall: false,
    artifactName: "KontoMate-Setup-${version}.${ext}",
  },
  mac: { target: [{ target: "dmg", arch: ["arm64", "x64"] }], category: "public.app-category.finance", identity: null },
  dmg: { artifactName: "KontoMate-${version}-mac-${arch}.${ext}" },
  linux: {
    target: [{ target: "AppImage", arch: ["x64"] }, { target: "deb", arch: ["x64"] }],
    category: "Finance",
    maintainer: "HadesFlow",
    synopsis: "Your money in one place, on your own computer",
  },
};
