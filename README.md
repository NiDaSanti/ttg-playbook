# T.T.G Playbook

Trained To Go. Draw a football play, run it, and find out right away if it works.

## Run it

```sh
npm install
npm run dev      # the app, at http://localhost:5173
npm test         # every test
npm run lint     # code style and common mistakes
npm run build    # the finished app, in dist/
```

New here? [Set up your computer](docs/setup.md), then read [how the code works](docs/codebase-guide.md). For the details, see the [technical document](docs/technical-document.md).

## The four places

The menu is in `src/components/AppIcon/apps.ts`. New features go inside one of these, so it stays short.

| Place | What it's for | Code |
| --- | --- | --- |
| Create | Draw a play and test it | `src/pages/PlayEditor` |
| Playbook | Every play, and watching one | `src/pages/PlayList`, `src/pages/PlayViewer` |
| Practice | Drills | `src/pages/Train` |
| Game Day | What to call, logging results, the call sheet | `src/pages/GameDay`, `src/pages/CallSheet` |

There's also the dashboard (`src/pages/Home`), Settings, and Step In (`src/pages/Step`), which is what a player sees when someone sends them a play.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/pages` | One folder for each page. `pages.ts` lists them all. |
| `src/components` | Pieces that more than one page uses. `Stage` is the 3D. |
| `src/engine` | The football: routes, coverage, who gets open. No screens in here, so it's easy to test. |
| `src/data` | The plays, formations and defenses that come with the app. |
| `src/types` | What a play, a result and the rest look like. Everything saved is checked against these. |
| `src/store` | What the app remembers while it's open. |
| `src/account` | Signing in, plans and payments. Pretend while developing, and off in the finished app. |
| `src/storage` | Saving. The only code that touches the browser's storage. |
| `src/sound` | The football sounds taps make. |
| `src/theme.css` | Colors and sizes, for every look. |

## How to add things

**A page:** make a folder in `src/pages` and add a line to `src/pages/pages.ts`. It becomes its own download, so it doesn't slow down the others.

**Something saved:** give it a name in `src/storage/keys.ts`, then use `savedList` for a list or `savedOne` for one thing. Never change a name that's in use, because people's plays are saved under it.

**A new field on a saved play:** make it optional in `src/types/draft.ts`, and old plays keep working. If old plays have to be rewritten, add a step to `src/storage/upgrades.ts`.

## Saving to a server, later

Everything is saved in the browser for now, so it's on one device only. `src/storage` is ready for more:

- `keys.ts` splits what's saved into the coach's work, which should follow them, and things about this device, which shouldn't.
- `disk.ts` is the one place that reads and writes. The app should keep using the copy on the device, so it's fast and works with no signal, and send changes to the server from here.
- `watch` already tells the app when something changed in another tab. Changes from a server can use it too.
- Every play has `savedAt`, so the newer one can win.

Still to decide: who can see what, and how a deleted play gets deleted on the coach's other devices.
