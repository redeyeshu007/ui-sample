# VINCARA OS static demo: report

Built 28 December 2026 from `WORKORDER_static_ui.md`. Start instructions are in [README.md](README.md).

## Page plan

The plan in [PAGE_PLAN.md](PAGE_PLAN.md) was put to Akash with the question in Section 3. **Akash's exact answer: "ok"**. It was built unchanged.

## Test results

Final run on 28 December 2026, as the tools reported it:

| Check | Result |
|---|---|
| Type check (`tsc --noEmit`) | No errors |
| Lint (`eslint src tests`) | No errors |
| Production build | Built, with the size warning noted below |
| Unit tests (`vitest run`) | 3 files, 24 tests passed: figures, player, source searches |
| Browser tests (`playwright test`, Microsoft Edge) | 4 passed in 7.1 minutes: full story, every page at six widths, page states, sample files |

The browser tests also checked for requests to other sites and console errors, and found none in the story, page and sample-file tests.

While building, the story test failed twice because a test selector matched more than one element. The selectors were corrected and the app was not changed for either.

## Screenshots and recording

- Every page in each role's navigation, plus sample detail pages: [screenshots/1440/](screenshots/1440/) and [screenshots/390/](screenshots/390/). File names are `<role>-<page>.png`.
- Screens that exist only during an action (policy reading, live stages, obligation sheet, quote on page, draft, rollback): `screenshots/story-*.png`.
- Loading and failed states: `screenshots/state-loading.png`, `screenshots/state-failed.png`.
- Recording of the full story: [recordings/full-story.webm](recordings/full-story.webm). The analyst's live run is at normal speed; the policy upload switches to 2x partway and the five replays are at 4x.

## Section 13, line by line

"Story n" means step n of the test `tests/e2e/story.spec.ts`.

| # | Requirement | Status | Proof |
|---|---|---|---|
| 1 | New, separate folder | Done | `vincara-ui-demo/`. Supplied files were only copied from. No existing VINCARA repository was present or touched. |
| 2 | Static, no backend | Done | Both browser specs record every request: none leaves localhost |
| 3 | Sample PDF dropped, flow plays | Done | Story 1 and 2 |
| 4 | Run analysis and see it run | Done | Story 2, `story-live-*.png` |
| 5 | Policy upload | Done | Story 1, `story-policy-reading.png` |
| 6 | Five or more successful runs, each different | Done | Story 8 replays RUN-001 to 005; RUN-006 is live |
| 7 | Every part and flow shown | Done | Story 1 to 9, `pages.spec.ts` |
| 8 | Page plan confirmed | Done | Above |
| 9 | A different dashboard for each role | Done | `screenshots/1440/*-dashboard.png`, `figures.test.ts` |
| 10 | Dashboard matches supplied design | Done | Same layout, motion and chart shapes; colours follow Section 4.2 |
| 11 | Navigation matches supplied design | Done | Dock, pill tabs, More menu, phone bar |
| 12 | Policy upload opens inside and shows clauses | Done | Story 1 |
| 13 | New analysis with policy loading beside it | Done | `tests/e2e/analysis.spec.ts`, `story-analysis-ready.png` |
| 14 | One flow, starting with full-page OCR | Done | Story 2 |
| 15 | Scan animation | Done | `story-policy-reading.png` |
| 16 | Data at the right, logs below | Done | `story-live-reading.png` |
| 17 | "OCR complete", then next stage | Done | Story 2, `story-ocr-complete.png` |
| 18 | Two tabs for the readers and the argument | Done | `story-live-readers.png`, `story-live-argument.png` |
| 19 | Neat names at the top, clickable | Done | Story 2 clicks each |
| 20 | Status and results as they happen | Done | `player.test.ts`: exactly the events up to each moment |
| 21 | Even spacing | Done by eye | Screenshots. Yours to judge. |
| 22 | Graph follows supplied code, more colour | Done | `story-graph.png` |
| 23 | Open Result redesigned | Done | `story-result.png`, `story-obligation.png` |
| 24 | Gradient style, nothing dull | Done | Screenshots |
| 25 | Gradient preloader | Done | `Preloader` in `src/App.tsx` |
| 26 | Off-white background | Done | `canvas` in `tokens.css` |
| 27 | Dashboard keeps the supplied colour | Done | `canvas-dashboard` and the three mesh shapes |
| 28 | Neon gradients on components | Done | Tiles, chips, bars, tabs, nodes |
| 29 | Clean approve and view screens | Done | One side-by-side frame, `src/ui/compare.tsx` |
| 30 | A separate place for each activity | Done | Decisions, Drafts, Sign-off, Rollout, Issues |
| 31 | Consistent buttons | Done | One `Button` component |
| 32 | Success popups | Done | `Toasts` in `src/ui/overlay.tsx` |
| 33 | Smooth movement | Done | 130 ms out, 240 ms in (set in code, not timed) |
| 34 | Form right, animation left | Done | `screenshots/1440/signin.png` |
| 35 | Quick sign-in for every role | Done | Used by every browser test |
| 36 | Logs kept per run, updating | Done | Result page, Logs tab |
| 37 | Nothing runs unseen | Done | Activity panel, story 2. Lists runs, replays, uploads and backtests. |
| 38 | No data typed into screens | Done | `source.test.ts` |
| 39 | Responsive | Done | No sideways overflow at 360, 390, 768, 1024, 1280, 1440, 1920 |
| 40 | Must not look made by AI | Yours to judge | I cannot certify this for myself |
| 41 | All supplied code used | Done | `shell.tsx`, `dashboard.tsx`, `charts.tsx`, `signin.tsx`, `flow.tsx` |

## Not done, or not checked

- **The full story was run by a script, not by a person by hand.** Please click through it once.
- **"Numbers that match or not" (Section 8.4) is not shown.** The run data records whether each quote was found, but no number check.
- Not tested: screen readers, a systematic keyboard-only pass, the reduced-motion setting, smoothness with a very long log, and browsers other than Microsoft Edge.
- Text contrast relies on the values measured in Section 4.2. I did not measure it again on the finished screens.
- Dropping a real file was tested with the file chooser and a non-sample file, not by dragging from the desktop.
- The rule "a person who started a check cannot approve it" is enforced, but the demo accounts never meet it, because only the analyst starts checks.
- The build warns that the main script is over 500 kB (about 240 kB compressed). It does not matter for a local demo.

## Choices I made that you may want to change

| Point | What the demo does |
|---|---|
| Viewer | Export, Replay and playback controls are hidden too, so the viewer has no action button at all |
| Policy detail | The analyst can open it as well as the admin, because New analysis can load the sample policy |
| Opening a result | Adds no activity line, although past data contains "opened a result" records |
| New rollouts | The four monitors start as "Unknown", since there is no data for them |
| Credit comment | The required comment names the reference product. The sample-content search skips comments for that reason. |
