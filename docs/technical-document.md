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
| Tests | 1,315 in 54 files |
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
| `/train`, `/train/:kind` | Practice. `kind` is `job`, a live drill (`open`, `man-zone`, `blitz`, `run-pass`, `run-way`, `route`), or `mine`, a set for whoever is practicing | |
| `/train/report` | Player reports: who practices on this device, and how each one is doing | |
| `/step` | A sent play | The play is after the `#` |
| `/game-day`, `/call-sheet`, `/settings` | | |
| `/stats` | Player stats from games | `player` or `game` |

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
| `Result` | One play called in a game: down, distance, yards, ending, what the other team ran. With player stats: the game, how it went (`how`) and who did what (`credits`) |
| `GameEvent` | What happens besides plays: a kick, penalty, timeout, extra point, new quarter, or a score fixed by hand. Keeps the down from before it |
| `Game` | One game: when it started, who it was against, the kind of football |
| `Sheet` | A coach's call sheet for one kind of football |
| `RepResult` | One practice answer: drill, plays, position (for `job`), right or wrong, seconds, and who practiced. Newer ones also keep what was asked, said and right |
| `Teammate` | Someone who practices on this device: a name or number, and a position |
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
6. **Throw.** `throwPicked` is used when `passTo` is set. Otherwise it's `followReads`: the hot route if the rush is fast, then each read in order, then anyone open. If nobody comes open during their route, `throwAnyway` throws to someone who finished and is open, or else to whoever has the most room, and that one is knocked down. A sack still stops it.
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
| `OPEN` | 2.5 yd | Room a receiver needs to be open on a short throw |
| `EASY`, `HARDER` | 14 yd, 0.03 | Each yard of throw past `EASY` needs this much more room |
| `HURRIED`, `IN_HIS_FACE` | 0.5 s, 0.8 yd | Extra room needed when a sack is this close |
| `DRIVE`, `TURN_BACK` | 0.9, 0.2 | Share of top speed a defender closes with while the ball is in the air: coming up, or going back or across |
| `LATE` | 0.7 | The same for a defender turning to run, in the run that's shown |
| `PROTECT` | 1.6 s | How long a pass block lasts after contact. Double teams last 1.5 times as long, and a fake adds time |
| `CUT`, `STRAIGHT` | 0.45 rad, 0.75 | A throw waits for the last turn this sharp, or this share of a straight route |
| `PICK` | 2 yd | A defender this close and in front picks it off |
| `FAST_RUSH` | 3 s | A rush that arrives sooner triggers the hot route |
| `GOOD_RUN` | 4 yd | Gain needed to count as a win |
| `PITCH_SPEED` | 14 yd/s | Speed of a pitch |
| `ARMS` | 2.4 yd | Beyond this, a handoff becomes a pitch |

These are tuned by judgment, and a test keeps the overall results near real football: how often a pass works, sacks, and interceptions. They aren't fitted to play-by-play data, and there's no luck: a real 35% of incomplete passes includes bad throws and drops, which the engine leaves out.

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

### Practice

`nextRep` in `src/engine/drill.ts` picks each rep. The `job` drill asks a question from `quiz.ts` before the snap, then plays the answer. In a set it doesn't repeat a question while it finds a new one.

The live drills run a play and take an answer while it moves:

| Side | Drill | Answer comes from |
| --- | --- | --- |
| Offense | `open` | The simulation, at the moment of the throw |
| Offense | `man-zone` | `coverageOf` |
| Offense | `blitz` | `blitzSide`: where the extra rusher lines up. Defenses that blitz from two places are left out |
| Defense | `run-pass` | `isRun` |
| Defense | `run-way` | `runSide`, turned around for the defense |
| Defense | `route` | `routeName`, for one receiver |

A drill is off when a kind of football has only one answer for it, like a blitz in 7-on-7 passing. Answers are picked evenly, so guessing the same one doesn't pay.

`toughest` in `src/engine/repStats.ts` lists what's being missed, from the last 5 answers on each play. Each one adds 15% to the chance that the next rep comes from the list, up to 50%. Two right in a row takes a play off it.

#### Player reports

Each rep is saved with the id of the player who was picked. Reps with no id belong to "You". `skillsOf` in `src/engine/report.ts` grades what the player's position needs (`DRILLS_FOR`):

- The last 20 reps of a drill count. With fewer than 8 there's no grade.
- The score is `(right - guess) / (1 - guess)`, where `guess` is how often a guess is right. At least 0.75 is Strong, at least 0.4 is Getting there, and below that is Needs work.
- Time to decide uses right answers at full speed only.
- A mistake is listed when it happened at least twice.

`nextUp` picks one thing to do next: the weakest skill that needs work, then one without enough reps, then the weakest that's getting there. `orderFor` picks the drills in the `mine` set, and weak ones come up more. Each player keeps their last 200 reps, and "You" keeps 1,000.

A set covers all plays, the starred ones, the coach's own, or one play (`/train?play=<id>`).

### Rules

`problemsIn(draft, allows)` in `src/engine/rules.ts` returns what a referee would flag, going only by the drawing. It warns and never blocks saving.

| Kind | Checked |
| --- | --- |
| High school | At most 4 behind the line, covered receivers, linemen over 2 yards downfield, no pushing |
| College | The same, with 3 yards for linemen, and pushing allowed |
| Pro | At least 7 on the line, covered receivers, linemen over 1 yard downfield |
| 9 and 8 players | At least 3 on the line, covered receivers, linemen over 2 yards downfield, no pushing |
| 6 players | At least 3 on the line, no pushing, no quarterback keeping it |
| Arena | At least 4 on the line. One player may be in motion toward the line |
| Flag | Rushers start 7 yards back, no blocking, no quarterback keeping it |
| 7-on-7 passing | No rushing, running or blocking |

All of them check for lining up offside, two players in motion, and motion from the line. All but arena check for motion toward the line.

- A fix is offered only when it leaves fewer problems than before.
- "My league allows this" saves `format:rule` in `allows` on the league, so allowing a rule in one kind of football doesn't change the others.
- Built-in plays, one-tap plays, blitzes, Surprise me and ideas follow the rules. The exception is Tush Push, which is in the 11-player book and is a foul in high school. Its description says so.
- Not checked: kicking plays, contact fouls, flag pitches and how many can rush, arena's limits on the defense, and leagues with their own number of players.
- The high school numbers come from the 2021 NFHS book. The pro numbers and the 7-on-7 passing rules haven't been checked against an official rulebook.

### Call sheet

A `Sheet` (`src/types/sheet.ts`) holds play ids for each situation, and a number for each play, kept apart for offense and defense. There's one for each kind of football. The rules are in `src/engine/callSheet.ts`:

- A play has one number everywhere on the sheet and keeps it until it's off the sheet. A new play takes the next number up, not one that was given up, because printed wristbands may still show it.
- `fillCalls` fills only the empty parts. Being good for the situation counts most, then starred and hand-drawn plays, then logged results, with a penalty for repeating a kind of play or an idea.
- Deleted plays are left out when the sheet is read.

`paper.ts` decides what goes on each page and `SheetPrint` draws it. The print window shows the same pages that go to the printer. While it waits, the printer's copy sits off the screen, and print styles swap it with the app. Pages are 10.2 by 7.4 inches, which fits letter and A4. The coach's sheet uses the biggest letters that fit on one page. Wristband cards are 4¾ × 2⅜ or 4 × 2 inches, with play names, drawings (`PaperPlay`), or one position's own jobs (`wristband.ts`).

Game Day lists the plays planned for the current down first, then the rest of the sheet.

### Where the ball is

`drive.ts` keeps the ball in yards from the goal line behind the offense, whichever team that is. `afterPlay` gives the next down, spot and side: the other team gets the ball after a touchdown, a turnover or a stop on 4th down. Field lengths come from `FORMATS` in `league.ts`. The situation is in the address, and also saved on the device (`store/game.ts`) for 6 hours. Kicks, safeties, penalties and the score aren't tracked yet.

### The game log

`logOf` in `src/engine/gameLog.ts` puts a game's plays (`Result`) and everything else (`GameEvent`) in one list by time. The score, quarter, timeouts left, drives and recap are all worked out from it and never saved, so undoing or deleting anything fixes them.

- `gameRulesOf` has each kind of football's periods, timeouts, kicks, extra points and penalties. These are the usual rules. A coach can fix the score by hand when a league differs.
- `askAfter` says what can still be added to the last entry: the extra point after a touchdown, or a run back after a turnover or a punt.
- `afterPunt`, `afterMiss` and `afterPenalty` in `drive.ts` move the ball. A penalty is marked from where the play started and never moves more than half the way to the goal line.
- After halftime, the team that kicked off first gets the ball.

Not kept: a running clock, kickoffs (the next drive starts at the usual spot, and the ball can be dragged), blocked kicks, and extra points run back.

### Player stats

`lineOf` in `src/engine/playerStats.ts` adds up a player's stats from the logged plays each time they're shown. Totals are never saved, so deleting or undoing a play fixes them.

- `scorebookOf` has each kind of football's rules: no runs in 7-on-7 passing, flag pulls in place of tackles, no fumbles in flag. A sack counts as a run everywhere but pro, arena, flag and passing.
- Two players can share a stop. Each gets a tackle, and half a sack.
- A turnover that isn't an interception is a fumble.
- `currentGame` picks the latest game, unless nothing was logged in it for 6 hours. The first play starts one.
- Game Day asks who did it only when there are players and something is on in `tracking`. Otherwise it works as before.

Not kept: kicking, penalties, return yards, laterals, and who was on the field, so offensive linemen have no game stats.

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
| The coach's work | plays, formations, routes, results, reps, teammates, games, game events, tracking, deleted, badges, league, starred, call sheets | Should sync |
| This device | account (practice only), unfinished, my spot, practice choices, theme, look, sky, sound, version | Stays local |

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
- Opening a link rejects codes over 16,000 characters, anything over 200,000 bytes once unpacked, more than 24 players, more than 60 spots on a route, and names over 100 characters. Everything is checked against a schema. A bad link shows a friendly error, and a play too big to send says so in the Send window.
- Anyone with the link can open the play. A link can't be revoked, and an old link may stop working if a built-in play is removed.

## 9. Security and privacy

**Today**
- Nothing a coach enters is sent to a server by the app. The only way a play leaves the device is a link the coach shares.
- Data in `localStorage` isn't encrypted. Anyone using the same browser profile can see it.
- Data from storage and links is validated before use.
- `log()` only writes to the console in development.
- `netlify.toml` sends security headers. The Content Security Policy only allows scripts, styles and data from our own site, plus the theme script in `index.html` by its hash, and the app can't be opened inside another site's page. A new server or payment provider has to be added there. `src/hosting.test.ts` fails if the theme script changes and the hash doesn't.

**Before accounts or a public launch**
- Decide who can see which plays, and enforce it on the server, not in the UI.
- Check every limit again on the server. The ones in the app can be skipped by anyone who sends requests themselves.
- Plan for minors. Players may be under 18, so names, stats and accounts need a legal and privacy review.
- Keep secrets out of the repository. `.env` files are already ignored by git.

## 10. Performance

| Download | Size | Gzipped |
| --- | --- | --- |
| Main bundle (JavaScript) | 340 kB | 108 kB |
| 3D stage | 625 kB | 160 kB |
| Built-in plays | 198 kB | 57 kB |
| Creator page | 107 kB | 34 kB |

- The 3D code loads only when 3D is opened.
- Built-in plays are generated once for each kind of football, then kept in memory.
- Scoring happens off the main thread.
- In 2D, the players and ball are drawn in their own layer (`over` in `Field`), so the field under them isn't repainted on every frame. The clock only writes attributes that changed.
- While 3D covers the 2D field, the 2D players aren't drawn.
- 3D waits until the graphics card has its shaders ready, up to 4 seconds, with "Opening the stadium…" on screen. Drawing sooner would freeze the page.
- Search results follow the typing in the background, and the address changes once the typing stops.
- Files in `/assets` are kept by the browser for a year (`netlify.toml`). Their names change whenever their contents do.

## 11. Quality

| Check | Command |
| --- | --- |
| Types and build | `npm run build` |
| Lint | `npm run lint` |
| Tests | `npm test` |

Tests cover the engine (including randomly made nonsense plays, in `rough.test.ts`), built-in data, storage, stores, link format, sounds, and 3D movement (nothing jumps, feet stay planted, and the ball is in the right hands). Every built-in play is parsed by its schema.

**Not covered:** there are no automated tests of the screens in the repository, and no continuous integration. The checks above are run by hand.

## 12. Deployment

`netlify.toml` runs `npm run build` and serves `dist`. All paths are sent to `index.html`, so links to inner pages work, except a missing file in `/assets`, which is a 404. A tab left open during an update reloads itself once if it asks for a page that's gone (`src/pages/missing.ts`). Any static host with the same rule would do. No environment variables are needed.

`.nvmrc` asks for Node 24. React Router needs at least 22.22, so older versions may not work.

## 13. Known limits

| Limit | Effect |
| --- | --- |
| No accounts or sync | Plays stay in one browser. Clearing its data deletes them |
| No offline start | Pages already loaded keep working, but the app can't be opened without a connection. There's no service worker |
| Simplified football | Drawings are checked against the rules, but a running play has no penalties, fumbles, interceptions, player skill or fatigue |
| Special teams | Can be drawn and watched, but not scored |
| The quarterback's choice is predicted | It's read from the drawn defense before the play runs, not from movement during it |
| Drills leave some plays out | Plays with extra ball handling or a quarterback's choice have no single right answer, so only Know your job uses them. Kicking plays aren't in any drill |

## 14. Adding a server

Not built. The plan is Supabase for accounts and data and Stripe for payments, when it's time. The code is prepared in these ways:

- The account screens (`/sign-in`, `/account`) only use the `Backend` type in `src/account/backend.ts`. Connecting a server means writing one object of that type and assigning it to `backend`.
- `practice.ts` is a pretend backend for development. It's left out of the production build, where `backend` is undefined and the account links are hidden.
- The app only learns a plan from `watch`. `pay` returns whether the payment page opened, not whether anyone paid. The server must set the plan after Stripe confirms the payment.
- `plans.ts` holds draft plans and limits. They're displayed, not enforced. Real limits have to be enforced on the server.

- Synced and local data are already separate in `keys.ts`.
- `disk.ts` is the one place that reads and writes.
- `watch` already updates the app when data changes elsewhere.
- Each saved play has `savedAt`, which allows the newest version to win. Results, games, game events and teammates have `changedAt`, set by `syncedList.ts`.
- Deleting a result, game event or teammate leaves a note in the `deleted` list, so another device can't bring it back.
- Ids are made on the device, so things can be created offline and sent later without changing.

**Suggested tables for players and games**

| Table | From | Points to |
| --- | --- | --- |
| `teams` | `Account.team` | its owner |
| `teammates` | `Teammate` | `teams` |
| `games` | `Game` | `teams` |
| `results` | `Result`, without `credits` | `teams`, `games` |
| `game_events` | `GameEvent` | `teams`, `games` |
| `credits` | `Result.credits`, one row each | `results`, `teammates` |
| `reps` | `RepResult` | `teams`, `teammates` |

- Every table needs a `team_id`, and a rule in the database that people only reach their own team's rows. The app doesn't save a team id: the server must set it from who is signed in, never from what the browser sends.
- Delete a teammate's reps and credits on the server when the teammate is deleted. The app leaves a note for the teammate only.
- Names may belong to children. Get legal advice on consent and privacy rules before storing them on a server.

**What has to change**
- `disk` is synchronous. A server isn't, so the local copy should stay the one the app reads, with changes synced in the background.
- Formations, routes, badges, the league, tracking, starred plays and call sheets have no changed date yet, and deleting a play, formation or route leaves no note. Moving them to `syncedList` adds both.
- "Newest wins" can lose edits made on two devices at once. Decide whether that's acceptable.

- Signing out leaves the plays on the device, so the next person to sign in there would see them. Decide what a shared tablet should do.

**Open questions**
1. Who can see a play: the coach, the staff, or the whole team?
2. Can more than one coach edit the same playbook?
3. Do players need accounts, or are links enough?
4. What happens to plays already on a device when a coach signs up?
