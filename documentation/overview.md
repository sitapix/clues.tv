
# Overview
A high level description of this codebase. Linked files/folders lead to relevant code locations for each concept. See the [glossary](../GLOSSARY.md) for what each of our words means

## _File Structure_
- The node project at the root of the repository is the "server project" (clues-server); written in typescript express
- The client directory contains the "client project" (clues-client); written in typescript react
- The shared directory contains the "shared project" (clues-shared); written in node typescript; contains enums/classes/types/etc. that are shared by both the server and client projects. Both projects utilize the shared project in the form of a local npm dependency

## _Environment Variables_
Environment variables are set by a .env file at the roots of the server and client projects. Copy from [server example](../.env.example) or [client example](../client/.env.example) and fill out variables as needed. Setting these variables isn't a requirement; if none are set: trivia games use test data and other APIs like clue decisions and host voice are disabled

## _[Sessions](../server/session/session.ts)_
- A "session" is an object that stores all of the relevant data for a particular game session. This includes client info for hosts and players, its current trivia game, and most importantly: its state
- Session state is ultimately how the client knows what to display. The behavior of most server code can be boiled down to: respond to a client event by updating session state, then send the results of that state changes back to the client
- All of the sessions that are active on the server are stored in [sessions](../server/session/sessions.ts), which also deletes the ones that everyone left. A game that isn't over yet is kept for much longer than a lobby, because people take breaks (see `getExpirationPeriodMs`)

## _[Game Flow](../server/session/game-flow.ts)_
- GameFlow decides what happens next in a game: which round it is, who picks the next clue, and when it's over. Each session has one
- [ClueFlow](../server/session/clue-flow.ts) plays a single clue, from when it's selected until everyone's seen its answer. Buzzing in, responding, and revealing decisions all happen here. When it's done with a clue it says so, and GameFlow takes it from there
- [Stage](../server/session/stage.ts) runs the timers, sounds, voice lines and announcements for both of them
- A clue is written in the order that it happens, so [ClueFlow](../server/session/clue-flow.ts) reads like the rules of the game. It uses `await` for anything that takes time
- Always wait using Stage (`wait`, `sleep`, `until`, or `announce`). If the game gets interrupted because someone skipped ahead, something went wrong, or everyone left, then whatever was waiting never continues. Waiting any other way would let an old clue interrupt a new one
- Each of these only knows about the ones below it: GameFlow uses ClueFlow and Stage, ClueFlow uses Stage, and Stage doesn't know about either
- The session only reads and writes its own state. It never talks to clients, and it never waits for anything
- Everything sent to clients goes through [Broadcast](../server/session/broadcast.ts), which knows who's allowed to see what (see [public-state](../server/session/public-state.ts)) and which order it has to arrive in
- Some rules have a home of their own: [rulings](../server/session/rulings.ts) (scoring and reversals), [game-preparation](../server/session/game-preparation.ts) (the lobby), [action-window](../server/session/action-window.ts), [pacing](../server/session/pacing.ts), [voice-lines](../server/session/voice-lines.ts), and [host-reactions](../server/session/host-reactions.ts) (what the host has to say about how the game is going)
- All of this can be tested without a server, a network, or waiting for real timers. See [session.test.ts](../tests/session.test.ts)

## _Clients_
- A "client" refers to any device running the client app whether as a host or player
- A client will generally be memorized and interacted with from the server using its socket ID
- In addition to its socket ID (which changes on disconnect), it also has a client ID which will always stay the same throughout a client's session
- On the client, hosts only need to consume session state in order to know which component to display
- Players, on the other hand, have a player state in addition to session state. This combination defines which component to display

## _React Context_
- Clients don't store the entire session object as state, but they do all store quite a bit of session data as state
- The [session store](../client/src/session/session-store.ts) listens to the server and keeps a [snapshot](../client/src/session/session-snapshot.ts) of everything this client knows. [Layout](../client/src/components/common/Layout.tsx) passes it down to all components (for both hosts and players), and they read it with `useSession`
- Anything about the current clue comes from the [clue view](../client/src/session/clue-view.ts), and anything about buzzing or responding on time comes from the client's [action window](../client/src/session/action-window.ts)
- All events from the server come in through [server-events](../client/src/session/server-events.ts). An offline client gets them from its debug commands instead

## _Back Button_
- Everything is on the same page, so the browser's back button would leave the site. Anything that can be closed calls `useBackButton` (see [back-button](../client/src/misc/back-button.ts)) while it's open. A game is always underneath all of those, and it asks before you leave
- All of them share one spare entry in the browser's history, see [BackStack](../client/src/misc/back-stack.ts)

## _Client Animations_
- Client animations are mostly built with an external tool. That is CSSTransitions of React Transition Group
- We use this tool to trigger specific CSS animations when certain client state changes. The best example of this are the SwitchTransitions set up for HostLayout and PlayerLayout. These are keyed on session state, and thus performs a specific animation as we leave one state, and a specific animation as we enter another state
- For more on the React code side, reference the [React Transition Group documentation](https://reactcommunity.org/react-transition-group). In clues-client, these animations are specified in .css files. They'll always be named for the .tsx file they accompany. An example are [these animations](../client/src/style/components/HostLobby.css) for host lobby boxes which are defined to slide in when entering the lobby state, and slide out when leaving the lobby state

## _Client Styles_
- Any color that's used in more than one place is a variable in [tokens.css](../client/src/style/tokens.css), including the ones that change with the background theme. Buttons, their focus outlines and how they react to being pressed are in [index.css](../client/src/style/index.css). Everything else is in a file named after its component
- Put `:hover` styles inside of `@media (hover: hover) and (pointer: fine)`, otherwise they'd get stuck after a tap on a touch screen
- A phone that's held sideways gets two columns: whatever there is to read is on the left, and whatever there is to do about it is on the right. All of that is at the end of [PlayerLayout.css](../client/src/style/components/PlayerLayout.css)

## _Socket Networking_
- Node uses socket.io and the worker uses WebSockets. Both send the same [events](../shared/src/socket-events.ts). The [event names](../shared/src/socket-constants.ts) are grouped by sender in plain objects (`as const`) with a type of the same name. Use `getEnumValues`, `getEnumName` and `isEnumValue` to work with them
- The session state, players, spotlight responder and response window ID arrive in one update so the client can show them together. Whatever a player still has the default of is left out, and a clue that several of them answered is only in there once (see [player-updates.ts](../shared/src/player-updates.ts))
- Within a session, hosts and players are associated with their socket ID, which is ultimately how we send messages to specific clients. IMPORTANT: socket IDs are transient, they're likely to change often and unpredictably. This codebase is actively concerned with handling that possibility
- Clients store a unique "client ID" so they can be remembered if they attempt to reconnect after disconnecting. This will always stay the same for a particular client, even as their socket ID changes
- Client events are handled seperately depending on if they were emitted by a [host](../server/session/handle-host-event.ts) or [player](../server/session/handle-player-event.ts). As a style rule: event handlers only check that a message makes sense. What to do about it is up to GameFlow (or ClueFlow, for anything that players do during a clue)
- A client that was only asleep or offline goes right back to its game. One that just opened the site asks with `AttemptReturn` instead, which doesn't lead back to a game that's been over for 10 minutes. If nobody finished the game and it's been 30 minutes since they played, they get to decide (see [ReturnScreen](../client/src/components/common/ReturnScreen.tsx)). After 4 hours, the client forgets about it without asking
- Joining, disconnecting and reconnecting works the same way for hosts and players, so it's shared in [client-connections](../server/session/client-connections.ts)
- The first clue selector is drawn at random from the connected players tied for the lowest score. A clue selector who loses their connection keeps their turn for five seconds. Leaving or getting kicked gives up the turn right away
- Clients get the board when a round starts and whenever they reconnect. During a clue, only that clue changes. Both updates use the same rules for hiding questions, answers and bonuses
- A tab can stay open across a release. Both servers check the socket protocol version when a connection starts, and the worker also checks it when a room wakes up. Older tabs get a message asking them to refresh
- Only screens showing a live response get updates while someone types. When everyone answers or wagers at once, the server keeps each draft private
- Every tab of a browser has the same client ID, so a new tab takes the old one's place. The old one gets told (see `takeOver`), and it hangs up, because anything that's sent to the whole room would still reach it. The same browser can be the host in one tab and a player in another, and then neither of them is replaced
- The [draft](../client/src/session/response-draft.ts) in a player's tab belongs to one response window. Quick edits share an update, but locking in sends the complete answer or wager right away. The server uses the last edit it received if time runs out
- A reconnect or pause keeps the same window ID. Until the server marks the player idle, their phone can resend a locked response for that window. A new prompt gets a fresh ID, even when the host asks for more detail on the same clue

## _Scheduled Action Windows_
- Time-sensitive player actions (buzzing, responding) are governed by "action windows" scheduled in real-world clock time, rather than timers that start whenever each client happens to hear about them
- Clients estimate their clock offset from the server so every phone can aim for the same opening time
- If the opening time is unknown, the server schedules the latest time it's willing to wait. Every potential responder confirms receipt of the window schedule. Once everyone has confirmed, the server moves the opening time forward if it can
- When the host knows the length of a clue, the server can send the opening time up to 1.2 seconds in advance. Phones still confirm receipt so the server can measure their connection, but the opening time is already set
- Heart trims the silence at the end of each line. The host divides the remaining audio by the playback speed, then adds 200ms. The lights take 900ms, so they start while the host is finishing the clue, and the last one comes on when the buzzer opens
- It isn't always known from the start. A streamed voice only has a length once all of it has arrived, and the browser's built-in voices never have one, so the TV estimates it from how fast they say each word (see [voice-progress.ts](../client/src/audio/voice-progress.ts)). Some of them, like Google's, don't tell us about words at all. Those still need confirmations
- The same goes for a miss. Everyone hears when the buzzers open again while the decision is still on screen, and a phone opens its buzzer at that time even if it hasn't heard that the decision is over
- The client timer UI stays hidden until the window's open instant, so the countdown appears simultaneously on every screen already showing the full duration

## _[Logging](../server/misc/log.ts)_
- All server logging flows through a single custom function: "debugLog". This is so that each log can be labelled by the system its a part of (i.e. connection, clue decision, game generation) and can be chosen to be logged or not depending on the current log level (which is ultimately set by an environment variable: LOG_LEVEL)

## _[Trivia Database](../server/api-requests/generate-trivia-game.ts)_
- Clues! has its own database for trivia clues. It holds three tables: "categories", the "clues" that belong to them, and "final_clues" for the Final Clue
- For example: within "categories" we have one called "Solar System". Within "Solar System" we have clues including one of difficulty=1 (easiest) which is "The Earth orbits around this star"
- The database is a single SQLite file. The server only reads from it, and only opens it when it starts. Without one, every clue is a placeholder
- `TRIVIA_DB_PATH` chooses which file all of this reads and writes. It defaults to "data/trivia.db", which isn't checked into git
- A worker can't open that file, so it reads its clues from a D1 database instead. `npm run build-clues` turns our database into `data/clue-edition.sql` (only clues from 2000 onward that don't need a picture or a video), and `npm run load-clues:local` loads that into the database that `npm run dev:worker` uses. Without it, games on a worker are made of test clues
- [cloudflare.config.ts](../cloudflare.config.ts) describes the worker and everything that it needs from Cloudflare, and [wrangler.config.ts](../wrangler.config.ts) is only about how it gets built

## _Buzz Tossup_
- Each phone times the tap from the scheduled opening. It allows up to 100ms for the browser to draw its first red frame. Waiting out an early buzz counts toward the reaction time, and a pause or reconnect doesn't restart the race
- The server limits the total credit for drawing the button and sending the buzz to the time it took the phone to confirm the window plus 100ms, capped at 500ms
- Once the first buzz arrives, the server waits 300ms for any faster ones that are still on their way
- If the best reactions are within 40ms of each other, it's too close to call. That's a "buzz tossup", and it's settled by a weighted random selection between only those players
- All players start with an equal weight of 1. Winning a buzz tossup halves a player's weight, while losing one doubles it. Thus everyone should win around the same number of buzz tossups
- Buzzing too early locks a player out for a quarter of a second
- The server confirms every buzz. If a phone doesn't hear back, it tells its player to tap again

## _Solo games_
- In a solo game, one client is both the host and the only person playing. It's in the session's list of hosts and its list of players, with the same socket ID, so it gets everything that either of them would (see `isSolo` in [Session](../server/session/session.ts))
- It's drawn with the player's screens. Anything that's normally only on the big screen is added to those when `hasBigScreen` isn't set
- Nobody else can join or watch one

## _Games without a big screen_
- These work like a solo game that other people can join (see `isPhonesOnly` in [Session](../server/session/session.ts)). Every player is also in the list of hosts, so every phone gets what a big screen would
- The session's creator is the only one who's in charge, and the only one whose phone makes any noise. Everyone else counts as a spectator who happens to be playing
- If the creator disconnects, the game pauses for five seconds and then someone else becomes the creator (see `handOver` in [GameFlow](../server/session/game-flow.ts)). If they left on purpose, there's no wait
- The correct answer isn't sent to anyone until it's revealed, because everyone who gets it is also playing. That goes for every other kind of game too, and for the big screen

## _[Bots](../server/session/bots.ts)_
- Bots are players without a phone. They react to the same updates that clients get, and act by calling the same functions, so the game never treats them differently
- A bot decides whether it knows a clue once, based on its level, its best and worst categories, the clue's row, and how hard that clue happens to be for everyone. All of these numbers live in [bot-brain](../server/session/bot-brain.ts)
- Hard bots are tuned so that three of them play a believable game: each one responds to about 19 clues and gets 86% of them right, and they get about 50 right between them
- A wrong answer comes from another clue that's asking for the same kind of thing, i.e. a different "river in Europe"
- [Wagers](../server/session/bot-wagers.ts) use the strategies that good players do. Hard bots always think it through, medium bots do about half of the time, and easy bots go with their gut
- They already know whether they're right, so their answers never go to OpenAI
- They can't start a game or vote to reverse a ruling, and they won't pick a clue unless there's a person here to play it

## _[Clue Decisions](../server/api-requests/clue-decision.ts)_
- It's ChatGPT. In other words, it's an OpenAI model whose job is to evaluate player clue responses
- Its reply must be: "correct", "incorrect", or "needs more detail"
- A [local checker](../server/misc/answer-checker.ts) goes first. If it's an obvious match, there's no API request. It also takes over if the request fails or times out, or if there's no API key. It allows for small typos, number formats, surnames, and alternatives in parentheses. Colleges go through [their own list](../server/misc/college-names.ts) first, which has the last word on them, so they never get sent to the API
- Reversal votes are the safety net for any bad ruling, and they're shown on the host's screen
- The next clue waits for a vote, but only for 10 seconds, and only once for each ruling. If nobody agrees with whoever started it, the game doesn't wait for them again unless someone else votes too

- Test #1: `trivia question: "This man was the second president of the U.S.". correct answer: "John Adams". response: "John"` should be `needs more detail`
- Test #2: `trivia question: "This is the color of the middle stripe of the U.S. flag". correct answer: "red". response: "red or white"` should be `needs more detail`
- Test #3: `trivia question: "She is the protagonist of Pride & Prejudice". correct answer: "elizabeth bennet". response: "the progatonist of pride & prejudice"` should be `incorrect`
- Test #4: `trivia question: "This is the longest running Netflix original series". correct answer: "orange is the new black". response: "OITNB"` should be `correct`
- Test #5: `trivia question: "This is the capital of Finland". correct answer: "helsinki". response: "hellsinky"` should be `correct`

## _Debug Mode_
- An offline client (not connected to a web socket) will always start up in debug mode. In order to run both the server and client in debug mode, the DEBUG_MODE environment variable must be set on the server (it will be set when using the "npm run dev" or "npm run debug" scripts on server)
- Debug mode enables a few tools and shortcuts for ease of testing, including these on client:
  - Debug panel in settings menu allowing you to use debug commands
  - Click clues on HostBoard to select them
  - Click the category name on HostClue to return to board
- And these on server:
  - Enables debug logging which includes some extra info like the position of clue bonuses, outgoing API requests, etc.
  - Forced clue decisions by responding with the desired response. A response may be "correct", "incorrect", or "detail"
  - Serves the QA dashboard at /qa: a tool that runs a host screen and any number of auto-joined players together in a single tab (see [client/qa-dashboard.html](../client/qa-dashboard.html) and [qa-dashboard](../client/src/misc/qa-dashboard.ts)). It comes with a few useful cheats e.g. add/subtract money, skip to a certain round

## _[Sound](../client/src/audio/host-audio.ts)_
- Music and sound effects are played using the Web Audio API (see [audio-context.ts](../client/src/audio/audio-context.ts)), and only by a screen that makes noise: the host, or a solo player
- Every file is a different volume, so [sound-effects.ts](../client/src/audio/sound-effects.ts) has a gain for each of them. Check these whenever a file changes
- Some of the sound effects are made by [make-sounds.mjs](../client/scripts/make-sounds.mjs) (it needs ffmpeg). Change them there instead of editing the files

## _[Host Voice](../client/src/audio/voice.ts)_
- Voice lines are spoken aloud by the host computer throughout the game. Most importantly, this voice reads out the clues but also filler lines like "correct" or "that's a bonus, you get to wager, etc."
- There are three TTS systems in use in Clues!: the first is API-requested OpenAI TTS with a very realistic sounding voice. This service costs money per request and is enabled/disabled with an environment variable
- OpenAI TTS audio is streamed to the host through the server (see [tts.ts](../server/api-requests/tts.ts)), so playback can begin before the whole file is generated
- The second is the built-in browser screen reader. This TTS is actually pretty good in terms of pronunciation, but is still very robotic. We support it because it's free and not API requested so if the API needs to be disabled or is otherwise not working for any reason: we can easily fall back on the screen reader
- The third is a small neural voice (mesm-tts Heart v3, Apache 2.0) that runs on the host's own device in a web worker (see [local-voice.ts](../client/src/misc/local-voice.ts)). It's free and nothing is sent to an API. Its files live in [client/public/voices/heart](../client/public/voices/heart) and are only downloaded when a host uses this voice. It's the default when OpenAI TTS is disabled, and falls back to the browser voice if it can't load. Text gets [spelled out](../client/src/misc/local-voice-text.ts) first because it mispronounces things like roman numerals
- Many timers in the game rely on the TTS system (i.e. when reading out the clue, we need to trigger the next state change once it's done being read aloud) but for various reasons, it's difficult to tell exactly how long a voice line will take to say out loud
- To solve this, we start the timer with an educated estimate that's intentionally generous. Once a line starts playing, the host tells the server how long it really is (unless it's a stream), and then again as soon as it's done speaking. Either way, the server ends the timer early. These timers are always hidden from players, so nobody notices

## _Pausing_
- The game pauses by itself when the host's screen disconnects, and resumes once it's back. The host can also pause it from the menu
- Every timer stops, and then picks up where it left off. A voice line that got cut off starts over
- All of this happens in [Stage](../server/session/stage.ts). Anything that waits using Stage also waits for the game to continue, so nothing else needs to know that it was paused
