# T.T.G Playbook: how the code works

This guide is for anyone opening the code for the first time. It explains what the app does, where each part lives, and what happens when a coach draws a play. You don't need to know football or TypeScript well to follow it.

For exact data formats, algorithms and limits, see the [technical document](technical-document.md).

## What the app does

A coach draws a football play, watches it run in 2D or 3D, and sees right away which defenses it beats. The app has four places:

| Place | What a coach does there | Address |
| --- | --- | --- |
| Create | Draws a play and tests it | `/plays/new` |
| Playbook | Browses every play and watches one | `/plays` |
| Practice | Does drills for each side of the ball: know your job, and reading the other team | `/train` |
| Game Day | Runs a whole game: the score, quarters and timeouts, what to call next, what happened, kicks and penalties, and a recap of what's working. Also builds and prints a call sheet, and keeps player stats at `/stats` | `/game-day` |

There's also a dashboard (`/`), Settings, and **Step In** (`/step`), the page a player sees when a coach sends them a play.

Everything runs in the browser. There is no server, no account and no database yet, so a coach's plays are saved on one device only.

## Run it

You need Node 24. If this is your first time, [set up your computer](setup.md) goes step by step.

```sh
npm install      # once, to get the packages
npm run dev      # the app, at http://localhost:5173
npm test         # every test
npm run lint     # code style and common mistakes
npm run build    # checks the types, then puts the finished app in dist/
```

## The big idea

The code is split so that **the football knows nothing about the screen**.

```mermaid
flowchart TD
  pages["pages: the screens"] --> components["components: shared pieces"]
  pages --> engine["engine: the football"]
  components --> engine
  pages --> store["store: what the app remembers"]
  store --> storage["storage: saving"]
  pages --> data["data: built-in plays"]
  data --> engine
  engine --> types["types: what a play looks like"]
  storage --> disk[("the browser's storage")]
```

Whether a receiver gets open is worked out in `src/engine`, with plain functions that take a play and give back an answer. The screens only draw that answer. This is why the football can be tested without opening a browser.

## Where things are

| Folder | What's in it | Start with |
| --- | --- | --- |
| `src/types` | The shape of everything that's saved | `play.ts`, `draft.ts` |
| `src/engine` | The football: routes, coverage, who gets open | `matchup.ts` |
| `src/data` | Plays, formations and defenses that come with the app, and the playbook's folders | `plays.ts`, `starters.ts`, `families.ts` |
| `src/pages` | One folder for each screen | `pages.ts` lists them all |
| `src/components` | Pieces more than one screen uses | `Field`, `PlayerMarker`, `Stage` (the 3D) |
| `src/store` | What the app remembers while it's open | `customPlays.ts` |
| `src/account` | Signing in, plans and payments. Only pretend for now | `backend.ts` |
| `src/storage` | Saving. The only code that touches the browser's storage | `keys.ts`, `disk.ts` |
| `src/sound` | Football sounds for taps: a catch, pads, a whistle and a kick | `taps.ts` |
| `src/theme.css` | Colors and sizes for every look | |

The app starts in `src/main.tsx`, which turns on the theme and sound and shows `src/App.tsx`. `App.tsx` sets up the pages and the menu.

## Two versions of a play

This is the most important thing to understand. A play exists in two forms:

- A **draft** is what the coach draws and what gets saved: "Z starts here, goes through these points, at normal speed."
- A **play** is what the app runs: "Z is at this spot at 0 seconds and that spot at 1.2 seconds."

`draftToPlay` in `src/engine/draft.ts` turns a draft into a play. `playToDraft` goes the other way, for copying a built-in play into the creator.

Drafts are easy to edit. Plays are easy to run. If you add something a coach can set, it usually needs a field on both, and a line in each of those two functions.

## What happens when a coach draws a play

1. **The page opens.** `EditorPage.tsx` finds the draft, or makes a blank one, and hands it to `PlayEditor.tsx`.
2. **The coach changes something.** Every change is an *action*, like "place a player" or "set these players." `editorReducer` in `src/engine/editor.ts` takes the old drawing and the action and returns the new drawing. It keeps earlier versions, which is how undo works.
3. **The score updates.** `useJudge.ts` sends the draft to a background worker, which runs it against every defense. Working in the background keeps drawing smooth.
4. **Unsaved work is kept.** About a third of a second after the last change, the draft goes into a short "unfinished" list, in case the page closes.
5. **The coach presses Run.** The play is worked out and animated on the field, in 2D or 3D.
6. **The coach presses Save.** `src/store/customPlays.ts` saves the draft, and the app opens the play's page.

The creator has four steps, and each has its own code in `src/pages/PlayEditor`:

| Step | What it's for | Files |
| --- | --- | --- |
| Line up | Offense, defense or special teams, kind of football, formation, pistol and wing, adding players | `PlayPanel.tsx` |
| Assign | Routes, blocks, who handles the ball, play action, whole plays, zones, coverages, kicks | `PlayPanel.tsx`, `PlayerPanel.tsx`, `BallPanel.tsx`, `PassOrder.tsx`, `ActionPanel.tsx`, `ZonesPanel.tsx`, `KickPanel.tsx` |
| Match up | Who covers or blocks whom | `MatchPanel.tsx` |
| Test it | The result against each defense, and ideas to improve it | `TestPanel.tsx`, `Goals.tsx` |

The buttons for the steps are in `StepRail.tsx`. On a tablet on its side they run down the left edge. On an upright tablet they sit on top of a sheet that pulls up over the field.

## How a play is run

`matchUp` in `src/engine/matchup.ts` takes two plays, one from each side, and works out what happens. In short:

1. It pairs each defender with who they cover, and each blocker with who they block.
2. It moves everyone in steps of 0.05 seconds. The offense runs its paths, and the defense reacts.
3. On a pass, it looks for a throw to someone with enough room. If nobody is open, the ball goes to whoever has the most room and gets knocked down, unless the rush gets there first. Longer throws and throws with a rusher close need more room, and the quarterback waits for the route to develop. A defender who gets in front picks it off. On a run, it plays until the runner is tackled or finishes the path.
4. It returns everyone's movement, the ball's path, and a result like "open, 12 yards deep."

There's no luck in it. The same two plays always give the same result.

`gauntlet.ts` runs one play against every defense, which is where "works against 12 of 18" comes from.

## Other parts of the engine

| To change… | Look in |
| --- | --- |
| One-tap routes, runs and blocks | `routes.ts` |
| Whole plays in one tap, like Mesh or Reverse | `concepts.ts` |
| Handoffs, pitches and fakes in a drawing | `moves.ts` |
| When the ball changes hands as a play runs | `handling.ts` |
| Read option and RPO | `decide.ts` |
| Who the quarterback looks at | `reads.ts` |
| Coverages and blitzes | `coverages.ts` |
| Football rules a drawing can break | `rules.ts` |
| Named zones, like the flat or a deep third | `landmarks.ts` |
| Zones drawn by hand | `areas.ts` |
| Play action | `playAction.ts` |
| Under center, pistol, shotgun and the wing | `backfield.ts` |
| Kickoffs, punts and field goals | `kicks.ts` |
| The written explanation of a play | `explain.ts` |
| Each player's job, in words | `jobs.ts` |
| Questions about a player's job, in Practice and Step In | `quiz.ts` |
| Drills, and which play comes next | `drill.ts` |
| Practice progress, and what to work on | `repStats.ts` |
| One player's report: skills, mistakes and what to do next | `report.ts` |
| The call sheet: its parts, numbers and filling it | `callSheet.ts` |
| Game Day suggestions | `results.ts` |
| A game's score, drives and recap | `gameLog.ts` |
| How each kind of football scores and splits up a game | `gameRules.ts` |
| Player stats from games, and how each kind of football counts them | `playerStats.ts` |
| Where the ball is, and what follows a play | `drive.ts` |
| What a wristband says for each player | `wristband.ts` |
| Kinds of football: flag, 8-player, pro and so on | `league.ts` |

## How plays are drawn

**2D** is an SVG, made of React components in `src/components`: the field, the players, their routes. When a play runs, `usePlayback.ts` moves the players directly on every frame, because asking React to redraw that often would be slow.

**3D** is in `src/components/Stage` and uses three.js. It works in three stages:

1. `tracks.ts` works out where everyone is, which way they face and when they step, for the whole play.
2. `body.ts` turns that into joints: knees, elbows, hands, and where the ball is held.
3. `createStage.ts` draws it, with the camera from `camera.ts` and effects from `effects.ts`.

Three.js is a big download, so it's only fetched when someone opens 3D.

## The looks

The app has a **Future** look and a **Classic** (Windows 2000) look, each in light and dark. There's also a **Developer** look for building the app. It's in Settings only while you run `npm run dev`. A line along the bottom shows which file the page is and which layout is on, and clicking the file opens it in your editor. The choice is written on the page as `data-look` and `data-theme`, and `src/theme.css` sets the colors and sizes for each.

When you style something, use the variables from `theme.css` and not fixed colors. Multiply sizes by `var(--size)` and text by `var(--type)`, because each look sets its own, and both are smaller with a mouse than for fingers. Check every change in Future and Classic, and on a phone. Coaches never see Developer, so don't check only there.

## Accounts

There's no server yet. Every screen about accounts talks to `backend` in `src/account/backend.ts`, which is one of two things:

- While you run `npm run dev`, it's the pretend one in `practice.ts`. No email is sent and nobody pays, so you can click through everything.
- In the finished app it's missing. Nothing about accounts shows, and the app works without one.

The pages are `/sign-in` and `/account`. Plans and their limits are in `plans.ts`. They're a draft, and nothing is locked by them.

## How to add things

**A page.** Make a folder in `src/pages` and add a line to `src/pages/pages.ts`.

**A one-tap route.** Add a line to the right list in `src/engine/routes.ts`. It shows up in the creator by itself.

**A whole play.** Add a line to `CONCEPTS` in `src/engine/concepts.ts`, with a route for each receiver from the outside in.

**A formation.** Add it to `FORMATIONS` in `src/data/formations.ts`.

**A football rule.** Each kind of football has its numbers in `RULEBOOKS` in `src/engine/rules.ts`, and the checks are in `find` in the same file. A new rule needs an id, a name in `RULE_NAMES`, and a check that says what's wrong, why, and how to fix it. It warns and never blocks. A test makes sure every built-in play is legal.

**A live drill.** Add its id to `src/types/rep.ts` and `DRILLS_ON` in `src/engine/drill.ts`, say in the same file which plays it uses and what the answer is, and give it words in `src/pages/Train/drills.ts`.

**A kicking play.** Add it to `SPECIALS` in `src/data/specials.ts`. `setUp` in the same file puts both teams on the field.

**A playbook folder.** Add it to `BUILT_IN` in `src/data/families.ts`, and say in the same file which plays go in it. A new play whose name nothing there knows makes a test fail, so none gets lost.

**Something saved.** Add a name in `src/storage/keys.ts`, then use `savedList` for a list or `savedOne` for one thing. Never rename one that's in use, because people's work is saved under it.

**A field on a play.**
1. Add it to the draft in `src/types/draft.ts`, as optional, so old plays still open.
2. If the running play needs it, add it to `src/types/play.ts` too, also optional.
3. Copy it across in `draftToPlay` and `playToDraft`.
4. Write a test that saves it and opens it again.

## Tests

Tests sit next to the code they check: `matchup.ts` has `matchup.test.ts`. Their names are plain sentences, such as "a fake never gives it up," so a failure tells you what broke. To run one file:

```sh
npx vitest run src/engine/matchup.test.ts
```

Tests cover the football, saving and the 3D movement. They don't cover the screens, so look at those in the browser.

## House rules

- Comments say **why**, in short plain sentences. The code already says what.
- Words on the screen are short and don't assume the reader's gender.
- Football logic goes in `src/engine`, never in a screen.
- Only `src/storage` may touch the browser's storage. The lint check enforces this.
- Run `npm test`, `npm run lint` and `npm run build` before you share a change.

## Words you'll see

| Word | Meaning |
| --- | --- |
| Line of scrimmage | Where the ball starts. It's `y = 0` in the code |
| Snap | When the play starts. It's time `0` |
| QB, RB, WR, TE, OL | Quarterback, running back, wide receiver, tight end, offensive line |
| DL, LB, DB | Defensive line, linebacker, defensive back |
| Man coverage | Each defender follows one receiver |
| Zone coverage | Each defender guards an area |
| Blitz | More defenders than usual rush the quarterback |
| Hot route | Where the ball goes if the rush comes fast |
| Reads | The order the quarterback looks at receivers |
| Read option | The quarterback watches a defender, then hands it off or keeps it |
| RPO | The same, but hands it off or throws it |
| Look | One thing the other team might do, such as a certain defense |
