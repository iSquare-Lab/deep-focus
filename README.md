# Deep Focus

![Deep Focus in the dark theme: a focus session running with its task named, ambient rain on, and the week chart with an 18-day streak](docs/screenshot-dark.png)

A calm focus timer for the browser. Work in focus sessions separated by short and long breaks, name what you
are working on, and watch your week take shape.

- **Timer**: focus, short break and long break with configurable lengths and sessions per cycle; optional
  auto-start for breaks and focus sessions. The timer counts against absolute end times, so it does not drift,
  keeps running in a background tab and survives a reload (phases that ended while the page was closed are
  still recorded).
- **Large progress ring** with the session's place in the cycle; it says when the timer is paused. A long
  break is earned by finishing the last focus session of a cycle; skipping one gives a short break.
- **Named sessions**: each session keeps the task it started with, so editing the task mid-session does not
  rewrite it. Open the app in two tabs and they share one timer; a finished session is counted once.
- **Sound, all generated with the Web Audio API** (no audio files): a soft bell chime when a phase ends, quiet
  taps on start and pause, and optional ambient noise (brown noise, rain-like filtered pink noise, or slow
  "waves").
- **No notifications needed**: the tab title shows the countdown and flashes when a phase ends while the tab is
  hidden.
- **This week**: focused minutes per day as a bar chart with the previous week drawn behind, a daily goal line,
  totals, daily average, today's progress and your current and best streak. Browse earlier weeks.
- **Keyboard shortcuts**: <kbd>Space</kbd>/<kbd>K</kbd> start or pause, <kbd>R</kbd> reset, <kbd>S</kbd> skip,
  <kbd>1</kbd>–<kbd>3</kbd> choose a phase, <kbd>T</kbd> edit the task, <kbd>N</kbd> next ambient sound,
  <kbd>M</kbd> mute the chime, <kbd>D</kbd> theme, <kbd>,</kbd> settings, <kbd>?</kbd> list of shortcuts.
- Light and dark themes (follows the system, with a remembered toggle), responsive down to 360 px with
  40 px touch targets on phones, reduced-motion aware.

On first visit the week view shows clearly labelled **example history** ("Example data · Clear"); one click
removes it. Your own sessions are kept in `localStorage` in this browser only. Nothing is sent anywhere.

## Run

```sh
npm ci
npm run dev      # development server
npm test         # unit tests (timer, cycle and labels, weekly aggregation, streaks, history, settings)
npm run lint     # oxlint
npm run build    # type-check and build to dist/
```

Requires Node 22.12 or later. The build uses relative URLs, so `dist/` works from any folder it is served from.

## Code

- `src/timer.ts`: the timer as pure functions of the current time (no drift, easy to test).
- `src/stats.ts`, `src/history.ts`: days, weeks, streaks, and adding finished sessions without duplicates.
- `src/timer-view.ts`, `src/stats-view.ts`: draw the timer card and the week, streak and recent cards.
- `src/settings-dialog.ts`, `src/dialogs.ts`, `src/shortcuts.ts`, `src/theme.ts`: settings with inline
  checks, dialog focus, keyboard shortcuts, light and dark theme.
- `src/audio.ts`: chimes and ambient noise made with the Web Audio API.
- `src/main.ts`: state, saving to `localStorage`, and wiring it all together.
- `src/styles/`: one stylesheet per area.
- `icon.svg` is the app icon, used for the listing and as the page's favicon; `docs/icon.png` is a 512 px
  copy of it.
- `public/THIRD_PARTY_NOTICES.txt` is copied into the build next to the font files it covers.

## Screenshots

[Dark theme](docs/screenshot-dark.png) · [Light theme](docs/screenshot-light.png) · [App icon, 512 px](docs/icon.png)

## Data and licences

- No external data. The example history is generated in the browser from a fixed seed and is labelled as
  example data.
- Font: [Manrope](https://github.com/sharanda/manrope) by Mikhail Sharanda, SIL Open Font License 1.1, bundled
  via `@fontsource-variable/manrope`. The licence text ships with the app in
  [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).
- Icons are drawn for this app.

## Licence

MIT, © 2026 iSquare Lab. See [LICENSE](LICENSE).
