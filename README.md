# Haku · AdGuard Home

A Haku extension that pauses ad blocking from a display and shows what your own [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome) blocks.

![The widgets](docs/widgets-dark.png)

- **Protection** (2×1, 2×2, 4×2): whether blocking is on, with buttons to pause it for 5 minutes, 30 minutes or an hour, add time and turn it back on. The smaller sizes pause for 5 minutes. AdGuard Home ends the pause itself.
- **Blocked** (2×1, 2×2, 4×2, 4×4): the share of requests blocked, and a bar per hour. 4×4 adds the counts and the average reply time.
- **Top list** (4×2, and 4×3 to 4×8): the most blocked sites, the busiest devices or the most visited sites. You pick one per widget.
- **Just blocked** (4×2, and 4×3 to 4×8): the latest blocked sites, and which device asked.

The share blocked, blocked requests, all requests and the reply time are sensors, with history.

Full pages can show whether protection is on, and how long a pause lasts.

## Set it up

In Studio, install the extension from `satorusaka/haku-adguard-home`, add the integration, and enter AdGuard Home's address, user name and password. If your AdGuard Home has no password, type anything in both.

AdGuard Home has no API keys and no read-only accounts, so this is the full administrator password. The extension sends it only to that address, to sign in, and only reads unless someone taps a button. A refused password is not tried again until you change it, because AdGuard Home locks an address out after five wrong ones. Never commit a password to this repository.

Things to know:

- A pause lifts everything AdGuard Home blocks, on every device, including blocked apps and parental control.
- Anyone at the display can tap the buttons. Turn off **Allow pausing** in the widget's settings to only show the state. It hides the buttons on that widget.
- **Top list** and **Just blocked** show the sites people in your home open, to anyone who can see the display.
- With two AdGuard Home servers, pausing one does little: devices also ask the other. Each is its own integration.
- The numbers need statistics turned on in AdGuard Home, and Just blocked needs the query log.

Haku reads AdGuard Home every 15 seconds.

## Develop

Needs Node 24. `npm install` brings [haku-sdk](https://github.com/satorusaka/Haku/blob/main/docs/sdk/getting-started.md), which has everything else.

| Command | What |
| --- | --- |
| `npm run preview` | The widgets with made-up data, at http://127.0.0.1:5181, following your edits |
| `npm run dev -- --settings settings.json` | The module in Haku's sandbox against your own AdGuard Home. Git ignores `settings.json`: `{ "address": "192.168.1.2", "user": "…", "password": "…" }` |
| `npm run build` | Rebuilds `release/` and `haku-extension.json` |
| `npm test` | The module in Haku's sandbox against a made-up AdGuard Home |
| `npm run verify` | Checks the release matches the source, Haku accepts it and every widget fits. Needs Chrome or Chromium |

| Path | What |
| --- | --- |
| `haku.config.ts` | The extension: its version, widgets, settings and what the module may reach |
| `src/module.ts` | The module Haku runs in its sandbox: AdGuard Home's API to reports |
| `src/capabilities.ts` | What the module reports to the four widgets |
| `src/protection.ts`, `src/blocked.ts`, `src/top.ts`, `src/recent.ts` | The widgets; `src/parts.ts` holds what they share |
| `src/complications.ts` | The small readings for full pages |
| `release/`, `haku-extension.json` | What Haku installs. Generated: run `npm run build` |

Tested with AdGuard Home 0.107.57, 0.107.71, 0.107.80 and 1.0.3.

## Release

Bump `version` in `haku.config.ts` (and a widget's own version if it changed), run `npm run build`, `npm test` and `npm run verify`, commit, then publish a GitHub Release whose tag is `v<version>`.

The icon is AdGuard Home's logo from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Apache License 2.0), resized. It belongs to its owner, who has no part in this extension.
