# Why `bundle.resources` looks the way it does — Stage 3 (3T2PGT4)

The runtime payload ships **inside the app**. This is what removes the
development-checkout dependence the one-product report flagged: the app no
longer looks for a `server.js` in anybody's home directory, it runs the
`vintctl` + `workspace-service` it was installed with.

## Do not put comments in `tauri.conf.json`

MEASURED 2026-12-09: a `_resources_comment` key under `bundle` fails the build
outright with

```
Error `"tauri.conf.json"` error on `bundle`: Additional properties are not
allowed ('_resources_comment' was unexpected)
```

Tauri validates the config against a strict JSON schema that permits no extra
properties, so explanatory notes belong in this file, not in the config.

## The two halves of the runtime

| Part | Ships how | Why |
|---|---|---|
| `vintctl.js`, `workspace-service.js`, `lib/*.js`, `NODE-PIN.json`, the provisioners | **inside the installer**, as `resources/runtime/…` | removes the development-checkout dependence — the app runs the code it was installed with |
| the pinned Node runtime itself | **provisioned on first run**, verified against the SHA256 in `NODE-PIN.json` | keeps the installer small while still pinning the runtime; the card explicitly permits "bundles **or securely provisions** a pinned runtime" |

## Paths are relative to `src-tauri/`

`bundle.resources` keys resolve from the directory holding `tauri.conf.json`
(that is `src-tauri/`), so a `desktop-runtime/` at the repo root is
`../desktop-runtime/…`. A `../../` prefix points one level **above** the repo
and silently ships nothing — the build still succeeds and the installed app
then fails at runtime with "the shipped runtime payload is missing from app
resources", which is a much more expensive way to find the same typo.

## The icon list may not name a file that does not exist

MEASURED 2026-12-09: leaving `icons/icon.icns` in `bundle.icon` on a
Windows-only build fails the bundle step. List only icons that are present in
`src-tauri/icons/`.
