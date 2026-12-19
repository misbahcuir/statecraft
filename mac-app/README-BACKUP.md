# IGAIC Radar (Mac app) backup

Source of the IGAIC Radar Electron app, kept here only as a backup.
It is not part of the Statecraft website and Vercel ignores this folder (.vercelignore).

Build on a Mac: `npm install`, then `npx electron-packager . "IGAIC Radar" --platform=darwin --arch=arm64 --icon=build/icon.icns --ignore="^/(dist|scripts)"`.
