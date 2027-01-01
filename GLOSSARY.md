# Glossary
The words this codebase uses for its own concepts. Use these names in code, comments, and docs

## The game
- **Session**: one group of hosts and players, and whatever game they're playing. It outlives any single game
- **Host**: a client showing the big screen. The **creator** is the host who started the session, and any other host is a **spectator**
- **Clue selector**: the player who picks the next clue
- **Spotlight responder**: the one player everyone is watching right now. All plays don't have one
- **Tossup**: the moment after the first buzz when faster ones might still be on their way. The fastest reaction wins, and one that's too close to call is a weighted random choice
- **Playing along**: answering the final clue just for fun, because there was nothing to wager. It never affects the score
- **Bot**: a computer player. The host adds them in the lobby, and they play by the same rules as everyone else. **People** are the players who aren't bots
- **Kicked player**: someone the host kicked from the game. Saved games call them `removed`, so the code does too. They can't come back or win, but their score stays up until the game is over
- **Pause**: the clock stops, and everything picks up right where it left off. Either the host asked for it, or the big screen is gone
- **Bonus**: what makes a clue special. A *wager* is for one player, an *all wager* is the final clue, and an *all play* is answered by everyone
- **Final reveal**: how the final clue ends, one player at a time: their wager, their response, then the ruling

## Rulings
- **Decision**: what a response was judged to be: correct, incorrect, or needs more detail
- **Ruling**: a decision once it's been applied: the score change, who got the clue right, and what's at stake if it's reversed
- **Reversal**: undoing a ruling because a majority of the connected players voted for it. It leaves everything as if the other decision had been made to begin with. In an all play, everyone who gave the same answer shares one vote
- **Appeal**: a ruling that players are voting on, shown on the big screen so that the whole room can argue about it

## Server
- **Game flow**: decides what happens next in a game: which round it is, who picks the next clue, and when it's over
- **Clue flow**: plays one clue, from when it's selected until everyone's seen its answer
- **Stage**: runs the show for both of them: timers, sounds, voice lines, and announcements
- **Broadcast**: what clients are told, who's allowed to know it, and which order it arrives in
- **Audience**: how messages get to clients. It's a socket.io room in production, and a recording in tests
- **Game preparation**: everything that happens in the lobby before a game starts: its settings, its preview, and generating it
- **Bot brain**: what one bot knows, how fast it is, and how it likes to play
- **Action window**: a stretch of time when players can act (buzz in or respond), scheduled so that it opens on every screen at once
- **Pacing**: how long each part of the game takes
- **Host reactions**: what the host has to say in between clues about how the game is going, like a streak or a comeback

## Client
- **Session snapshot**: everything a client knows about its session. Every screen is drawn from one
- **Clue view**: what's happening with the current clue, from the snapshot
- **Host audio**: everything the host's computer plays out loud: the music, the sound effects, and the voice
