# Working on Clues!

A couch co-op trivia game: a big screen shows the board, and phones are the buzzers. Read [README.md](README.md) for how to run it, [documentation/overview.md](documentation/overview.md) for how it works, and [GLOSSARY.md](GLOSSARY.md) for what we call things. Use the glossary's names in code, comments and docs.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Installs the server, the client and the shared package |
| `npm run lint` | Checks formatting and common mistakes. `npm run format` fixes the formatting |
| `npm run typecheck` | Type checks everything but the client |
| `npm --prefix client run typecheck` | Type checks the client |
| `npm test` | Builds the worker, then runs every test |
| `npx tsx --test tests/unit.test.ts` | Runs one test file |

Run the first three checks and `npm test` before you call something done. The worker tests use whatever was built last, so run `npx cf build` first if you run one of those by itself.

## Things to know

- The same game runs in two places: a Node server (`server/controller.ts`) and a Cloudflare worker (`worker/`), with one Durable Object per room. Rules belong in `server/session`, which both of them use, so nothing in there can need Express, a running socket.io server, files or anything else that a worker doesn't have. Importing socket.io's types is fine, and so is `node:crypto`
- Games are saved as checkpoints. If you change what's in one, raise `CHECKPOINT_VERSION` in `server/session/checkpoint.ts`. Games from before that can't be restored, so it ends any that are being played when it's deployed
- The correct answer never goes to any client until it's revealed
- `data/` isn't in git. It has the clue database, which can't be rebuilt from the repo, so never delete or commit it. Without it, clues are placeholders, and tests don't need it
- `DEBUG_MODE` has to stay off for anything that gets deployed
- The worker is set up with `cf`, in `cloudflare.config.ts`. `wrangler.config.ts` is only about how it gets built

## Style

- Comments are lowercase and conversational, and say why instead of what
- Text in the app is plain and in sentence case. A single phrase doesn't end with a period
- If players would notice a change, add it to the unreleased section of [documentation/patch-notes.md](documentation/patch-notes.md), written for them. Leave out anything only a developer would care about
- Colors come from the variables in `client/src/style/tokens.css`, and fonts are in `client/src/style/font.css`
- Sizes, spaces, corners, outlines and how fast things move come from there too. [documentation/design-system.md](documentation/design-system.md) says what each one is for, how buttons look and where they go. Read it before changing how anything looks or moves. A size or a speed that isn't in it needs a comment that starts with `one-off:` and says why, or a test fails

## Git and releases

- Work on a branch and open a pull request into `main`, with a short, plain title. They get merged with a merge commit
- This is a fork, so `gh` needs `--repo sitapix/clues.tv`. Otherwise it might use the original repo
- Merging into `main` updates the test site, and pushing a version tag releases to the real one. Never merge, tag or deploy unless you were asked to. The steps are in the [README](README.md#releases)
- In workflows, pin actions to a full commit, give each job only the permissions it needs, and only let the deploy step see the Cloudflare token
