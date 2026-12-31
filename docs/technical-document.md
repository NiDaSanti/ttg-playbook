# T.T.G Playbook: technical document

This document describes the architecture, data model, simulation, storage and known limits of T.T.G Playbook. It's for engineers who will build on it or review it. For a gentler tour of the code, start with the [codebase guide](codebase-guide.md).

Figures here were measured on December 29, 2026.

## 1. Summary

T.T.G Playbook is a single-page web app with no backend. A coach draws a play, and a deterministic simulation runs it against a set of opponents in the browser.

| | |
| --- | --- |
| Type | Client-side single-page app, served as static files |
| Backend | None. No accounts, API, analytics or server storage |
| Persistence | `localStorage`, one device and one browser |
| Built-in plays | 488: 20 hand-drawn, 468 generated from formations, concepts and kicking setups |
| Kinds of football | 10 formats, from 5-on-5 flag to 11-player pro |
| Tests | 1,118 in 39 files |
| Hosting | Set up for Netlify (`netlify.toml`) |

## 2. Technology

| Area | Choice |
| --- | --- |
| UI | React 19, CSS modules, lucide-react icons |
| Routing | React Router 8, browser history |
| State | Zustand 5 for shared state, a reducer for the editor |
| Validation | Zod 4 |
| 3D | three.js 0.188 |
| Build | Vite 8, TypeScript 6 in strict mode |
| Tests | Vitest 4 |
| Lint | ESLint 10, typescript-eslint, React Hooks and React Refresh rules |

TypeScript also runs with `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` and `erasableSyntaxOnly`, so enums and parameter properties aren't allowed.

## 3. Architecture

```mermaid
flowchart LR
  subgraph main["Main thread"]
    UI["Pages and components"]
    ED["editorReducer"]
    ST["Zustand stores"]
    PB["usePlayback (SVG)"]
    TG["Stage (three.js)"]
  end
  subgraph worker["Web workers"]
    J["judge"]
    F["findIdeas"]
  end
  UI --> ED
  UI --> ST
  ST --> LS[("localStorage")]
  UI -- "draft" --> J
  J -- "scores" --> UI
  UI -- "draft" --> F
  F -- "ideas" --> UI
  UI -- "Matchup" --> PB
  UI -- "Matchup" --> TG
```

**Main decisions**

| Decision | Reason | Cost |
| --- | --- | --- |
| The engine is pure functions with no UI imports | It can be tested alone, and the same code runs in a worker | UI data must be converted into engine types |
| Drafts and plays are separate types | Drafts suit editing, plays suit running | Each new field needs a conversion both ways |
| The simulation has no randomness | Results are repeatable and can be tested | It gives one outcome, not a probability |
| Animation bypasses React | No re-rendering on each frame | Refs and DOM attributes are managed by hand |
| All persistence goes through `src/storage` | One place to add syncing | None of note. An ESLint rule enforces it |

### Routes

Each route is a separate download, defined in `src/pages/pages.ts`. All of them are fetched 1.5 seconds after startup, so later navigation is instant.

| Path | Page | Parameters |
| --- | --- | --- |
| `/` | Dashboard | |
| `/plays` | Playbook | |
| `/plays/new` | Creator | `?from=<play id>` starts from a copy. `?side=` sets the category |
| `/plays/:id` | Play viewer | `?vs=<play id>` picks the opponent |
| `/plays/:id/edit` | Creator | |
| `/train`, `/train/:kind` | Practice. `kind` is `open`, `run-pass` or `man-zone` | |
| `/step` | A sent play | The play is after the `#` |
| `/game-day`, `/call-sheet`, `/settings` | | |

## 4. Data model

Schemas are in `src/types`, written with Zod. TypeScript types are inferred from them, so the checks and the types can't drift apart.

### Coordinates and units

| | |
| --- | --- |
| Distance | Yards |
| `x` | 0 to 53.3, sideline to sideline, left to right as drawn |
| `y` | −15 to 40. 0 is the line of scrimmage, positive is downfield |
| Time | Seconds after the snap. Negative is before it, during motion |

`src/engine/coords.ts` is the only place that flips `y` for SVG. `src/components/Stage/scene.ts` converts to three.js, where downfield is −z.

### Play: what the engine runs

| Field | Meaning |
| --- | --- |
| `id`, `version`, `name`, `category` | `category` is `offense`, `defense` or `special-teams` |
| `kind` | How a built-in play is grouped. A coach's own plays don't have one |
| `players[]` | See below |
| `teamSize`, `fieldWidth` | Left out means 11 players and 53.3 yards |
| `ballCarrier` | Who runs with it |
| `passTo` | Always throw to this player |
| `reads[]`, `hotReceiver` | The order the quarterback looks, and the throw against a fast rush |
| `moves[]` | Up to 4 exchanges, each `{ to, how }`. `how` is `hand`, `pitch` or `fake` |
| `decide` | `{ key, then }`. `key` is `end` or `backer`, `then` is `keep` or `throw` |
| `rushers[]` | Defenders who rush |
| `beats`, `stopsAt` | A hand-drawn defense that stops a certain play, and when |
| `kick` | `{ type, side, by, returner, to }`. `type` is `kickoff`, `onside`, `punt` or `field-goal`. `side` is the team being taught |
| `goodOn[]`, `notes[]`, `description` | Situations, words on the field, and a summary |

A **player** has an `id`, `label`, `side`, `group` and `start`. The `path` is a list of `{ x, y, time }`. Optional fields are `motion`, `option` (a second assignment and when to use it), `covers` (`'man'` or the middle of a zone), `takes` (who they cover or block), `job`, `area` and `zoneName` (a zone drawn by hand, as an outline, and what it's called) and `pushes` (shoves the runner from behind).

The schema also checks that:
- player ids are unique
- a path starts at the player's start at time 0, and its times increase
- the ball carrier, receivers and everyone in `moves` are on offense, and rushers are on defense

### Draft: what's edited and saved

A draft has drawn `points` and a `speed` in place of timed paths. Speeds are 4, 6 and 7.5 yards per second for slow, normal and fast. Facts about the ball are kept on the players (`carries`, `target`, `hot`, `read`, `gets`, `decide`), so removing a player also removes their part in the play.

`draftToPlay` and `playToDraft` in `src/engine/draft.ts` convert between the two.

### Other records

| Record | Contents |
| --- | --- |
| `League` | Players per side, yards for a first down, field width, format |
| `Result` | One play called in a game: down, distance, yards, ending, what the other team ran |
| `RepResult` | One practice answer: drill, plays, right or wrong, seconds |
| `Badge` | A challenge won, and with which play |
| `MyFormation`, `MyRoute` | A coach's own reusable pieces |

## 5. The simulation

`matchUp(taught, opponent)` in `src/engine/matchup.ts` returns a `Matchup`: the play with both sides moving, the ball's path, the pass if there is one, and an `Outcome`.

### Steps

1. **Options** (`runOptions`). Each player with a second assignment takes it if the defense shows what it's waiting for.
2. **Quarterback's choice** (`runDecision`). The key defender is found, and the engine predicts from the drawn defense whether they go after the back. The play is then rewritten as a give, a keep or a throw.
3. **Hand-drawn answer.** If the defense says it `beats` this play, its drawing is used as is, and the outcome is `stopped`.
4. **Scene** (`sceneOf`). Coverage and blocking are paired up. The coach's own matchups come first, and the rest are paired by lowest total distance (`pairs.ts`). Exchanges are timed by `handling.ts`.
5. **Rehearsal** (`act`). Everyone moves with no throw, to find when the rush arrives and where defenders are.
6. **Throw.** `throwPicked` is used when `passTo` is set. Otherwise it's `followReads`: the hot route if the rush is fast, then each read in order, then anyone open.
7. **Final run** (`act` again, with the throw), then `outcomeOf`.

### Special teams

A `special-teams` play has both teams drawn on it, so it doesn't need an opponent. `runSpecial(play)` runs it. With a `kick`, that's `runKick` in `kicks.ts`: the snap, the rush, the ball in the air and the run back. Without one it's a fake, which goes through `matchUp` like any other play.

The kick outcome is `blocked`, `good`, `caught`, `returned` or `loose` (somebody other than the returner got it). A field goal is `good` if it gets away before the rush. Distance and wind aren't considered. The field in the model ends 40 yards past the line, so long kicks are drawn shorter than real ones.

### Movement

The simulation advances in fixed steps of 0.05 seconds. The offense follows its paths, apart from blockers who are engaged. Defenders steer toward a goal and take time to change direction. The goal depends on the job: rush, man coverage, zone coverage, or chase the runner once they've seen it's a run. Defenders believe fakes for a moment and see exchanges late. A defender with a hand-drawn zone stays inside its outline.

### Constants

| Constant | Value | Meaning |
| --- | --- | --- |
| `STEP` | 0.05 s | Time step |
| `SPEED` | 5.2 / 6 / 6.8 yd/s | DL / LB / DB |
| `BALL_SPEED` | 20 yd/s | Pass speed |
| `TURN` | 0.22 s | How quickly someone changes direction |
| `READ_RUN` | 0.3 / 0.55 / 0.9 s | Before DL / LB / DB see it's a run |
| `HOLD` | 2.2 s | How long a run block lasts. Double teams last 1.5 times as long |
| `OPEN` | 2.5 yd | Room a receiver needs to be open |
| `FAST_RUSH` | 3 s | A rush that arrives sooner triggers the hot route |
| `GOOD_RUN` | 4 yd | Gain needed to count as a win |
| `PITCH_SPEED` | 14 yd/s | Speed of a pitch |
| `ARMS` | 2.4 yd | Beyond this, a handoff becomes a pitch |

These are tuned by judgment so results look sensible. They aren't fitted to real game data.

### Outcomes

| Type | The offense wins? |
| --- | --- |
| `open` | Yes, if the catch plus most of the open room (0.9 yards per yard of space, up to 8) reaches 4 yards |
| `run` | Yes, if it gains 4 yards or more. A push from behind only needs 2 |
| `covered`, `sack`, `stopped` | No |

### Scoring and ideas

`runGauntlet` runs a play against every look: 18 defenses for 11-player football and 6 for smaller games. A defense is tested against up to 9 offensive plays.

Stars come from the share of wins: all is 5, at least 75% is 4, 50% is 3, 25% is 2, and below that is 1.

`findIdeas` tries single changes to a play. It tests them first against only the looks that beat it now, then runs the best against everything, and returns up to three that win more.

`useJudge` runs scoring in one worker and ideas in another. While the scoring worker is busy, only the newest draft waits, and older ones are skipped. A score counts toward badges after the drawing has been still for 700 ms.

### Game Day suggestions

`suggest` in `src/engine/results.ts` ranks plays by an estimated chance of working. Each play starts with a prior, adjusted for the situation and the expected look. Logged results then shift it, and results from a different situation or look count for less.

## 6. Rendering

**2D.** SVG components draw the field. `usePlayback` runs one `requestAnimationFrame` clock and writes transforms straight to the DOM. The timeline uses the same clock.

**3D.** `Stage` is loaded on demand.

| File | Role |
| --- | --- |
| `tracks.ts` | Samples every player's position, speed, facing and steps at 60 per second |
| `body.ts` | Poses 18 joints for each player, places the ball, and simulates the tackle fall |
| `crew.ts` | Builds the stick figures and the ball |
| `field.ts`, `effects.ts`, `marks.ts` | The field and stadium, bursts and trails, routes and zones |
| `camera.ts` | Behind, close, eyes, sideline, and three sky views |
| `createStage.ts` | Owns the renderer and scene, and frees them when it closes |

If WebGL isn't available, a message points back to the 2D view. Motion effects in 2D respect `prefers-reduced-motion`.

## 7. Storage

`src/storage/keys.ts` lists every key, in two groups.

| Group | Keys | With accounts |
| --- | --- | --- |
| The coach's work | plays, formations, routes, results, reps, badges, league, starred | Should sync |
| This device | unfinished, my spot, theme, look, sky, sound, version | Stays local |

- **Reading.** `savedList` checks every item with its schema. Items that fail are left out, and the raw data is copied to `<key>-backup` first, so the next save can't destroy it.
- **Writing.** A change reads storage again before writing, so another tab's save isn't lost. Writes return `false` if the browser refuses, and the UI can say so.
- **Tabs.** Lists listen for the browser's `storage` event and update.
- **Upgrades.** `upgrades.ts` runs numbered steps once on each device. There are none yet. New fields should be optional so they don't need one.
- **Early read.** `index.html` reads the theme and look directly, before the app loads, to avoid a flash of the wrong colors.

`localStorage` usually holds about 5 MB per site, and each save rewrites the whole list. Large playbooks will need IndexedDB or a server.

## 8. Sending a play

A play is sent as a link with no server involved (`src/data/sendLink.ts`):

`/step#<JSON, deflated, then base64url>`

- Built-in plays are sent by id. A coach's drawing is sent whole, without its description, situations, notes or save date.
- The part after `#` isn't sent to the web server.
- Opening a link rejects codes over 16,000 characters, checks everything against a schema, and allows at most 24 players. A bad link shows a friendly error.
- Anyone with the link can open the play. A link can't be revoked, and an old link may stop working if a built-in play is removed.

## 9. Security and privacy

**Today**
- Nothing a coach enters is sent to a server by the app. The only way a play leaves the device is a link the coach shares.
- Data in `localStorage` isn't encrypted. Anyone using the same browser profile can see it.
- Data from storage and links is validated before use.
- `log()` only writes to the console in development.

**Before accounts or a public launch**
- Decide who can see which plays, and enforce it on the server, not in the UI.
- Add security headers, including a Content Security Policy. `netlify.toml` has none now, and the inline script in `index.html` will need a hash or nonce.
- Plan for minors. Players may be under 18, so names, stats and accounts need a legal and privacy review.
- Keep secrets out of the repository. `.env` files are already ignored by git.

## 10. Performance

| Download | Size | Gzipped |
| --- | --- | --- |
| Main bundle (JavaScript) | 338 kB | 109 kB |
| 3D stage | 623 kB | 162 kB |
| Built-in plays | 135 kB | 33 kB |
| Creator page | 86 kB | 28 kB |

- The 3D code loads only when 3D is opened.
- Built-in plays are generated once for each kind of football, then kept in memory.
- Scoring happens off the main thread.

## 11. Quality

| Check | Command |
| --- | --- |
| Types and build | `npm run build` |
| Lint | `npm run lint` |
| Tests | `npm test` |

Tests cover the engine, built-in data, storage, stores, link format, sounds, and 3D movement (nothing jumps, feet stay planted, and the ball is in the right hands). Every built-in play is parsed by its schema.

**Not covered:** there are no automated tests of the screens in the repository, and no continuous integration. The checks above are run by hand.

## 12. Deployment

`netlify.toml` runs `npm run build` and serves `dist`. All paths are sent to `index.html`, so links to inner pages work. Any static host with the same rule would do. No environment variables are needed.

`.nvmrc` asks for Node 24. React Router needs at least 22.22, so older versions may not work.

## 13. Known limits

| Limit | Effect |
| --- | --- |
| No accounts or sync | Plays stay in one browser. Clearing its data deletes them |
| No offline start | Pages already loaded keep working, but the app can't be opened without a connection. There's no service worker |
| Simplified football | No penalties, fumbles, interceptions, player skill or fatigue |
| Special teams | Can be drawn and watched, but not scored |
| The quarterback's choice is predicted | It's read from the drawn defense before the play runs, not from movement during it |
| Drills leave some plays out | Plays with extra ball handling or a quarterback's choice have no single right answer |
| No throw without a target | When no one is picked, running a play with no defense shows no ball |

## 14. Adding a server

Not decided or built. The code is prepared in these ways:

- Synced and local data are already separate in `keys.ts`.
- `disk.ts` is the one place that reads and writes.
- `watch` already updates the app when data changes elsewhere.
- Each saved play has `savedAt`, which allows the newest version to win.

**What has to change**
- `disk` is synchronous. A server isn't, so the local copy should stay the one the app reads, with changes synced in the background.
- Only plays have `savedAt`. The other records need a changed date too.
- Deletes leave no trace now. Syncing needs a record of what was deleted.
- "Newest wins" can lose edits made on two devices at once. Decide whether that's acceptable.

**Open questions**
1. Who can see a play: the coach, the staff, or the whole team?
2. Can more than one coach edit the same playbook?
3. Do players need accounts, or are links enough?
4. What happens to plays already on a device when a coach signs up?
