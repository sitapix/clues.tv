# Clues!

Clues! is a free couch co-op trivia game. The board goes on a TV or a computer, and everyone buzzes in and answers on their own phone. There's nothing to install on the phones, and nobody has to sign up.

<p>
    <img src="documentation/images/board.png" height="330" alt="The board on a TV, with six categories and the scores of three players">
    <img src="documentation/images/buzzer.png" height="330" alt="A player's phone, with a clue and a big red buzzer">
</p>

- **Play your way:** on a TV with friends, with only phones, or solo
- **Bots:** add up to five of them, from easy to hard
- **A host who talks:** clues are read out loud, by a voice that runs on your own device or by OpenAI
- **Forgiving answers:** small typos, last names and nicknames count, and players can vote to overturn a bad ruling
- **Fair buzzers:** the fastest reaction wins, even on a slow connection
- **Your own rules:** choose the rounds, the timers and the years that clues come from

The menu has a Help section with the rules. See the [patch notes](documentation/patch-notes.md) for what's new, and the [known issues](documentation/known-issues.md) for what doesn't work yet.

## Run it yourself

You'll need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/sitapix/clues.tv.git
cd clues.tv

# installs the server, the client and the shared package
npm install

npm run build-all
npm run prod
```

Open http://localhost:3000 on your computer or TV and choose "Host a game". Then scan the QR code with any phone that's on the same wifi.

The game works without any more setup, but every clue is a placeholder unless there's a clue database at `data/trivia.db`. That's a SQLite file, and its tables are in [trivia-db-file.ts](server/api-requests/trivia-db-file.ts).

### Settings

All of these are optional. Copy [.env.example](.env.example) to `.env` to change them.

| Variable | What it does |
|---|---|
| `PORT` | The server's port. It's 3000 by default |
| `TRIVIA_DB_PATH` | Where the clues are. It's `data/trivia.db` by default, and leaving it empty always uses placeholders |
| `OPENAI_SECRET_KEY` | Lets an OpenAI model judge answers that aren't an obvious match. Without it, a local checker judges all of them |
| `USE_OPENAI_TTS` | Set it to `true` for OpenAI's host voices. They need the key above, and OpenAI charges for them |
| `DEBUG_MODE` | Turns on debug tools and more logging |
| `LOG_LEVEL` | How much to log, from 0 to 2 |

## Development

Clues! is written in TypeScript. There are a few parts to it:

| Folder | What's in it |
|---|---|
| `client` | The React app, for the big screen and for phones |
| `server` | The Express and socket.io server, and the rules of the game |
| `shared` | Types and constants that both of them use |
| `worker` | Runs the same game on Cloudflare |
| `tests` | Unit tests, and real games against a real server and a real worker |
| `tools` | Scripts for working on the game |

Read the [overview](documentation/overview.md) for how it all works, and the [glossary](GLOSSARY.md) for what our words mean.

Run the server and the client in two terminals, and open http://localhost:5000. Both of them update when you change their code.

```bash
# the server, in debug mode
npm run dev

# the client
cd client
npm run dev
```

There are other ways to run it too:

- **On a local Cloudflare worker:** `npm run dev:worker`, and open http://localhost:8787. It has clues of its own, see [the overview](documentation/overview.md#trivia-database)
- **Without a server, to work on the UI:** `npm run debug` in the `client` folder
- **A host and any number of players in one tab:** build the client, run the server in debug mode, and open http://localhost:3000/qa

### Before you open a pull request

```bash
# check the formatting and look for common mistakes. "npm run format" fixes the formatting
npm run lint

# type check everything but the client, which gets checked whenever it's built
npm run typecheck

# build the worker and run every test
npm test
```

If players would notice your change, add it to the [patch notes](documentation/patch-notes.md).

### Releases

Every pull request gets checked by GitHub Actions. Once it's merged into `main`, it goes on the test site.

To release what's on `main`:

1. Run `npm run prepare-release 1.2.0` with the new version. It updates the version everywhere, and moves the unreleased patch notes into it
2. Merge that into `main` with a pull request, and try it on the test site
3. Tag it: `git switch main && git pull && git tag v1.2.0 && git push origin v1.2.0`
4. Approve it on the Actions page. Once the real site is updated, the patch notes get published as a GitHub release

To go back to an earlier version, run the Release workflow again and choose that version's tag. Games that are being played should keep going, but they might skip back to the last clue. If the two versions have a different `CHECKPOINT_VERSION`, those games end.

## Credits

Clues! started out as [jparty!](https://github.com/iRedlon/jparty) by Isaac Redlon, with additional programming by Theodore Redlon. [@snzow](https://github.com/snzow) contributed too. Everything else, like the music, fonts and voices, is listed in the menu under Credits.

## License

The code is open source under the [MIT License](LICENSE). It doesn't cover third-party assets, like the music and the fonts, which have their own terms.
