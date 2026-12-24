
# [Clues!](https://clues.tv)
### _a free couch co-op trivia game_

## [Patch Notes](documentation/patch-notes.md)
## [Known Issues](documentation/known-issues.md)

# Development
Read the [overview](documentation/overview.md) for a high level description of the codebase. The game is split into three separate
node packages: "client", "server", and "shared"

### _Setup_
You'll need [Node.js](https://nodejs.org) 22.18 or newer
```
# install node modules in server, client and shared
npm install
```

### _Play_
```
# build everything, then run the game in production mode
npm run build-all
npm run prod
```
Open http://localhost:3000 on your computer or TV, then scan the QR code with any phone that's on the same wifi. The game works without
any extra setup, but it'll use placeholder trivia clues until you download some real ones

### _Get real clues_
```
# download combined_season1-42.tsv from https://github.com/jwolle1/jeopardy_clue_dataset, and then import it into data/trivia.db
npm run import-clue-dataset -- path/to/combined_season1-42.tsv

# later on: add newer games from j-archive.com. this waits 20 seconds between games, because their robots.txt asks for that
npm run update-trivia-db -- --write
```
Restart the server afterwards. The dataset's author asks that it isn't used for anything public, so keep these games to yourself

### _Develop_
```
# run the server in debug mode (enables client debug tools and additional logging), and restart it whenever its code changes
npm run dev

# in a second terminal: run the client with hot reloading, connected to that server. open http://localhost:5000
cd client; npm run dev

# or, run the whole game on a local Cloudflare worker. open http://localhost:8787
npm run dev:worker

# or, run a client that isn't connected to anything (i.e. for iterating UI design)
cd client; npm run debug
```
The QA dashboard at http://localhost:3000/qa runs a host and any number of players in a single tab. It needs a server in debug mode and a
client that's been built

### _Test_
```
# type check the server, the shared package, and the tests. the client gets type checked whenever it's built
npm run typecheck

# build the worker, run the unit tests, and play through real games against a real server and a real worker
npm test

# check the formatting and look for common mistakes
npm run lint

# format everything
npm run format
```

# License and Disclaimer
This project is open source under the [MIT License](LICENSE)

Clues! is fan-made. It is not affiliated with, endorsed by, or sponsored by Jeopardy Productions, Inc. or Sony
Pictures Entertainment. _Jeopardy!_ is a registered trademark of Jeopardy Productions, Inc. The MIT License covers the code in this
repository only; third-party assets (such as trivia clue data and music) remain subject to their own terms, as listed in the in-game
credits