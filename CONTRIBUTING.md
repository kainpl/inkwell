# Contributing to Inkwell

Open regular pull requests against `dev`. The `main` branch tracks releases. CI runs formatting-independent code checks and tests on Windows, Linux and macOS for both branches.

Install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), Node.js 24 and stable Rust. Then run `npm ci` and `npm run dev` from the repository root.

Before opening a pull request, run:

```sh
npm run lint
npm run typecheck
npm test
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Record user-facing changes under **Unreleased** in the [changelog](CHANGELOG.md).

When preparing a release, move the pending entries into a dated version section and add notes in `.github/release-notes/vX.Y.Z.md`. Update the version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`. Merge the release into `main` and push an annotated `vX.Y.Z` tag on the release commit. The Release workflow publishes only after all tests and native builds pass.

The first paragraph of the release notes also appears in the update notice inside the app. Keep it short and self-contained.

The workflow signs update packages with the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` repository secrets and publishes `latest.json`, which installed copies read. Keep an offline backup of the key and its password. Installed copies accept only updates signed with this key, so without it they need a manual reinstall. This key is separate from a Windows or Apple code-signing certificate.

`npm run build:win` and its macOS and Linux counterparts do not need the key.
