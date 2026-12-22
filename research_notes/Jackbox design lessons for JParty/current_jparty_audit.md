# Current JParty player and host experience (source audit)

## What is every session state from lobby to game over, and what do the TV and phone show?

### Takeaway
Eleven session states drive both screens. Every state has some phone status text, but between buzzes most phones only show status and a scoreboard. Only clue picking has no timer.

### Cited Findings
Path key: `S/`=server/session, `H/`=client/src/components/host, `P/`=client/src/components/player, `C/`=client/src/components/common, `M/`=client/src/misc, `CSS/`=client/src/style, `sh/`=shared/src. All are relative to /Users/steven/dev/jparty/.claude/worktrees/recursive-sprouting-hamming. Everything here comes from reading code; the game was not run.

- States are defined in sh/session-constants.ts:5-17, announcements at :30-39, player states at :49-56. The TV view is chosen in H/HostLayout.tsx:286-354, the phone view in P/PlayerLayout.tsx:114-178, and phone status text in P/PlayerIdle.tsx:63-215.

| Order | State | TV | Phone | Advances by |
|---|---|---|---|---|
| 1 | Lobby | Logo, "Join on your phone" QR, address, code, player list with signatures and practice-buzz flash, Start, Game/Leaderboard tabs, presets, years slider, round 1 category preview with Shuffle (H/HostLobby.tsx:187-318) | Join form (P/PlayerLobby.tsx), then "You're in!", practice buzzer, signature button; one randomly chosen player also gets Start game (P/PlayerIdle.tsx:90-98,234-245; S/session.ts:243-259) | Host or that player presses Start |
| 2 | ReadingCategoryNames (each full-board round) | Dollar values fill in, then full-screen category cards slide past one by one (H/HostRound.tsx:32-39,88-100). Board names stay blank until introductions finish (H/HostBoard.tsx:85-88) | "Here come the categories" / "Watch the big screen", scoreboard | Each voice line ending (S/handle-player-event.ts:200-235) |
| 3 | PromptClueSelection | Board; footer "{Name}, pick a clue on your phone!" and all scores (H/HostBoard.tsx:99-115) | Picker: whole board, "Your pick!". Others: "{Name} is picking", scoreboard, "Answers" with reversal votes | Picker's tap only, **no timer**; moves on if the picker disconnects (S/session.ts:293-298) |
| 4a | ReadingClueSelection (normal clues) | Card zooms out of the board: category "for $X", "From the year YYYY", large value | "Get ready", category, value | Voice end |
| 4b | Announcement overlay (Daily Double, All Play, Final, final clue, new round, game over). This is an overlay, not a state | Full-screen gold text; Daily Double spins | Same title, "Watch the big screen" (P/PlayerIdle.tsx:77-79) | Voice, min 3 s (6 s for Final) |
| 5 | WagerResponse (wager clues only, before the clue) | "The category is" and category. Daily Double: signature, name, live wager. Final: "x/y players submitted" (H/HostWager.tsx, H/ResponderInfo.tsx) | Wagerer: wager form. Others: "{Name} is wagering" / "Wagers are being made". Final at $0 or less: "You're sitting this one out" / "You need more than $0" | Submit(s), or 15 s (Final 30 s) |
| 6 | ReadingClue | Full clue text | Clue text too (P/PlayerClue.tsx:24-45); buzzer visible but locked, "Wait for it...". Special clues: "Get ready to type" / "This one's for {Name}" | Voice end |
| 7 | ClueTossup (normal clues) | "Know it? Buzz in!", then timer | "Get ready...", then red "Buzz", then "Buzzed!". Already answered: "You've had your turn" / "Everyone else can still buzz in" | First buzz plus tossup delay, or 5 s |
| 8 | ClueResponse | Clue, timer, responder signature, name and **live-typed answer**. All Play/Final: "x/y players submitted" | Responder: "What's your answer?". Others: "{Name} is answering" / "{Name} beat you to it" | Submit, all submitted, or 15 s (Final 30 s) |
| 9 | WaitingForClueDecision | Same clue and response, no "judging" indicator. Final: "Bet $X", "$Y if right", then response | "Is it right?" / `You said "…"`; onlookers "{Name} is answering". Final: "Here come the answers", then each bet and response | Judge reply, min 1 s after submit; Final steps 2 s each |
| 10 | ReadingClueDecision | Signature flips to CORRECT / INCORRECT / NEEDS MORE DETAIL and ±$; answer in gold if the clue is over. All Play: "N CORRECT RESPONSES", up to 3 names, ", and others..." | Own: green "Correct! +$X" or red "Not quite -$X" or "Be more specific". Others: "{Name} got it!" / "missed it" / "Nobody got it"; animated scoreboard; Reverse | Voice, min 3 s; then back to 3, 7 or 8, next round, or 11 |
| 11 | GameOver | "Game over!" announcement; then winner title, podium top 3, other players, Play again / Leave | "You won!" / "It's a tie for first!" / "You finished 2nd" "with $X", scoreboard | Host presses Play again |

- Between rounds, finishRound shows the round announcement, then categories (S/handle-player-event.ts:974-1031). The Final clue is force-selected (:1003-1008, 1022-1025).
- The last clue of a round is auto-selected with "Final clue of the round!", skipped if that clue has a bonus (S/handle-player-event.ts:323-368).
- The lowest scorer picks first in every round, including round 1, where everyone is tied and the alphabetically last name wins (S/session.ts:969-971). Otherwise the last correct responder keeps the board.
- Presets (sh/trivia-game-settings.ts:263-277): Normal is 6x5 at $200 (1 Daily Double), 6x5 at $400 (2), Final; years 2010+; 61 clues, about 35 min by the code's own 0.6 min/clue estimate (:21,49-54). Party is 5x3 at $200 (1 DD, 2 All Play), 5x3 at $400 (2 DD, 3 All Play), Final; years 2020+, easy; 31 clues, about 20 min.
- Generated games already drop clues containing "seen here", "pictured here", "featured here" or "shown here", avoid duplicate answers within a category, and allow at most one quotation category per round (server/api-requests/generate-trivia-game.ts:72-90,187-193).

### Inferences
- The winner may appear on phones before the TV announces it: GameOver state is emitted at S/handle-player-event.ts:982, before the leaderboard await (:996) and announcement (:1010), and phones suppress the "Game over!" text (P/PlayerIdle.tsx:77).
- The TV could briefly show the results screen before the "Game over!" overlay for the same reason.

### Gaps
- Whether that early TV results screen is visible in practice needs a live run.

## What are the timers, delays and animation durations, and how does each state advance?

### Takeaway
Pacing is voice-led: the server waits on a generous estimate and cuts it short when the host browser reports speech finished. Input windows are 5 s to buzz and 15 s to answer or wager, doubled to 30 s in Final.

### Cited Findings
**Player windows and settings**
- Defaults for every preset: buzz 5 s, response 15 s, result 3 s. Custom ranges: buzz 1-10 s, response 1-15 s, result 1-10 s, rounds 1-10 (sh/trivia-game-settings.ts).
- Final wager and response windows are doubled to 30 s (S/session.ts:537-539).
- Windows open at a synchronized clock time: 500 ms minimum delay (or RTT/2+250), 5000 ms worst case, 500 ms closing slack (S/session.ts:508-528). Clients estimate the server clock from the best of 3 samples (M/socket.ts:10-38).

**Voice and state delays**
- Voice estimate is 2500 ms + 120 ms per character, divided by speed (sh/audio-constants.ts:8-13; S/session.ts:555-557), capped at 60 s (:22) and ended early by the host (M/audio.ts:587-589,638-641; S/session-utils.ts:314-350).
- Minimum announcement 3000 ms, Final 6000 ms; All Play result adds 2000 ms (S/session.ts:508-528).
- Voice-line delays: normal 1000 ms, Daily Double 1250, Final 1000, board fill 1500 in rounds 2+; 4000 ms when nobody can wager in Final (S/handle-player-event.ts:19-26).
- Tossup window after the first buzz: 750 ms divided by clue difficulty 1-5, so 750 down to 150 ms (S/session.ts:591-601).
- Final reveal, lowest score first: 2 s breath, then per player at least wager 2 s + response 2 s + decision 3 s, so roughly 7 s or more each (S/handle-player-event.ts:625-759; S/session.ts:281-283).
- Judge request timeout 10000 ms, after which the answer is ruled incorrect (server/api-requests/clue-decision.ts:8,71-75).

**Animations**
- Screen transitions: 1050 ms in / 1000 out for lobby and game over, 450/200 otherwise (H/HostLayout.tsx:360). Phone screens switch instantly (P/PlayerLayout.tsx:202).
- Board fill: 7 bursts at 220 ms, 2000 ms total (H/HostBoard.tsx:17-18; H/HostRound.tsx:12).
- Category card: zoom in 600, zoom out 500, slide 700; clue card 600 in, 200 out (CSS/components/HostRound.css).
- Announcement: zoom 600, Daily Double spin 900 with 350 delay, card 400 (CSS/components/HostAnnouncement.css).
- Result: decision flip 500, responder pop 200/150, response fade 300, answer fade 250 (CSS/components/ResponderInfo.css:24-54; H/ResponderInfo.tsx:130,170-177).
- Phone: status pop 200 ms (CSS PlayerLayout.css:254-258); scoreboard rank change 900 ms, score change fade 300 ms (CSS/components/PlayerScoreboard.css:19,58-60).
- Timer slides in over 500 ms (CSS/components/Timer.css:43-49), ticks every 250 ms, and turns yellow at 5 s or less (C/Timer.tsx:14,31).
- Podium: 800 ms rise, 250 ms stagger, winner last; title and buttons at 1300 ms.
- Ambient: kaleidoscope 28 s, squares 24-39 s.

**System**
- "Too soon!" 800 ms (P/PlayerBuzzer.tsx:14); join timeout 8000 (P/PlayerLobby.tsx:14); start timeout 30000 (H/HostLobby.tsx:21); disconnect banner after 1500 (C/ConnectionStatus.tsx:10); toast 5000 (C/ServerMessage.tsx:10).
- Socket ping interval and timeout 10000 ms each (server/controller.ts:25). A session expires after 10 min with nobody connected (S/session-utils.ts:19-48).

### Inferences
- A failing judge could hold the screen for longer than 10 s. The call sets no `maxRetries` (clue-decision.ts:63-67) and the OpenAI client defaults to 2 retries (node_modules/openai/client.js:101), so the worst case may be about 30 s.
- Because buzz time is 5 s and the warning threshold is 5 s, the buzz timer is always in its warning color.

### Gaps
- Real elapsed time per clue was not measured. The 35 and 20 min figures are the code's estimates.

## What is every piece of player-facing copy, and how many variants does each line have?

### Takeaway
Announcer lines have 1 to 8 variants chosen without an immediate repeat, but none react to streaks, comebacks, score gaps or answer history. On-screen announcements have one version each.

### Cited Findings
**Announcer lines** (sh/audio-constants.ts; selection avoids an immediate repeat, sh/utils.ts:16-33)

| Line | Variants | Text |
|---|---|---|
| Welcome (:90-96) | 5 | "Welcome to j-party! Let's begin." / "It's time to play j-party! Let's get started." / "Welcome to j-party! Let's get right into it." / "Welcome to j-party! Let's get started." / "This is j-party! Let's get started." |
| First category (:98-102) | 3 | `The categories are: "{X}",` / `Our first category will be: "{X}",` / `In this round, we'll have: "{X}",` |
| Middle category (:105-111) | 5 (3 distinct) | `"{X}",` three times / `next it'll be: "{X}",` / `then: "{X}",` |
| Last category (:113-117) | 3 | `and finally: "{X}".` / `and lastly: "{X}".` / `and the last will be: "{X}".` |
| Quoted word (:119-123) | 3 | `All of the answers in that category will contain the word "{Q}".` / `Each answer in that category will contain the word "{Q}".` / `Every answer there will have the word "{Q}" in it.` |
| Quoted letter (:125-129) | 3 | `All of the answers in that category will start with the letter "{Q}".` / `Each answer in that category will start with the letter "{Q}".` / `Every answer there will begin with the letter "{Q}".` |
| Quoted other (:131-135) | 3 | `Note that "{Q}" is in quotations.` / `Keep in mind that "{Q}" is in quotations.` / `"{Q}" is in quotations there.` |
| Quoted multiple (:137-141) | 3 | `Notice the "{Q}" in quotations.` / `Note that the "{Q}" are each in quotations.` / `Keep in mind that the "{Q}" are in quotations there.` |
| Pick prompt (:221-231) | 7 (6 first in a round) | "Make a selection {S}." / "{S} controls the board." / "It's up to you {S}." / "Go ahead {S}." / "Where are we headed {S}?" / "Where to next {S}?" / "It's all yours {S}." |
| Category swept (:237-241) | 3 | "Nice work {S}, you cleared that whole category. Where to next?" / "You got every clue in that category {S}. The board is still yours." / "{S} swept {C}. Well done! It's still your choice." |
| Clue selected (:235) | 1 | "{Category} for {Value}" |
| Daily Double, first (:193-198) | 4 | `{S} found our first daily double in "{C}"! Best of luck.` / `And there's the first daily double. {S} gets to wager on "{C}". Good luck.` / "And that's our first daily double. Best of luck {S}." / `{S} found the first daily double of the game in "{C}"! Good luck.` |
| Daily Double, second (:200-205) | 4 | `{S} found our second daily double in "{C}"! Just one more left on the board. Best of luck.` / `And there's the second daily double of the game. {S} gets to wager on "{C}". Good luck.` / "And that's our second daily double! There's only one more left on the board. Best of luck {S}." / `{S} found the second daily double of the game in "{C}"! Good luck.` |
| Daily Double, last (:207-212) | 4 | `{S} found the last daily double of the game in "{C}"! Best of luck.` / `And there's our final daily double. {S} gets to wager on "{C}". Good luck.` / "And that's our last daily double. Best of luck {S}." / `{S} found the last daily double of the game in "{C}"! Good luck.` |
| All Play (:155-159) | 3 | `All play! Everyone gets to respond in the category: "{C}"` / `You found an all play for: "{C}"! Everyone can respond.` / `That's an all play! Everyone get ready to respond in: "{C}".` |
| Correct (:243-253) | 8 | "Correct!" "Right!" "Well done." "Good." "That's the answer." "That was it." "That's right." "You got it." |
| Incorrect | 6 | "Incorrect." "Sorry, no." "That isn't it." "No, I'm sorry." "No, that isn't it." "I'm afraid not." |
| More detail | 4 | "That needs more detail. Try again {N}." "Could you be more specific?" "Could you add some detail?" "Could you please clarify, {N}?" |
| Correct answer (:298-304) | 5 | "The correct answer was {A}." "It was {A}." "The answer was {A}." "The answer there was {A}." "{A} was the answer." |
| Last clue of round (:160-165) | 4 | "This is the final clue in the round." / "This round is almost over! One more clue to go." / "Here comes the final clue in the round." / "One clue to go." |
| Double round (:166-171) | 4 | "{L} is in the lead with {$}. Clue values will be doubled in the next round." / "{L} has the lead as we head to double j-party. All clue values are doubled in this round." / "It's time for double j-party! All the clues are worth twice as much here. {L} has the lead with {$}." / "Well played everyone. We're headed to double j-party! There's plenty of money on the board to take the lead from {L}." |
| Full-board last round (:172-176) | 2 | "This is the last round! {L} has the lead with {$}." / "Here comes the final round! {L} is the one to catch." |
| Final intro (:150-154) | 3 | "It's time for final j-party! Get ready to wager. The category will be..." / "It's final j-party! Time to make a wager. The category is going to be..." / "It's time for final j-party! If you have any money, get ready to wager. You'll be dealing with..." |
| Final clue intro (:187-191) | 3 | "And here's your final clue..." / "Here's your final clue..." / "Now, here's your final clue..." |
| Final wager reveal (:287-296) | 2 first, 3 next | "Let's start with {N}." / "{N}, you're up first."; "{N}." / "Next, {N}." / "On to {N}." |
| Final and All Play rulings (:270-284) | 5 / 3 | "{N} got it." "Well done {N}." "Nice one {N}" "That's right {N}." "{N} knew it." / "Sorry {N}, that wasn't it." "{N} didn't know it." "Sorry {N}, that's not right." |
| Game over (:177-182) | 4 | "Congratulations {L}! You're a j-party champion. Thanks for playing!" / "Well played {L}! You won! Thanks for playing!" / "{L} won the game! Great work! Thanks for playing!" / "Your j-party champion is {L}. You rock! Thanks for playing!" |
| Game over with leaderboard (:214-219) | 4 | Same four, adding "you claimed {spot}" |

- The pick prompt is spoken only when the picker changed, kept control after a Daily Double, or swept a category (S/audio.ts:113-141).

**On-screen announcements**, 1 each (M/ui-constants.ts:47-56): "Daily Double!", "Final Jparty!", "All Play!", "Final clue of the round!", "Double Jparty!", "Final round!", "Game over!".

**TV lobby and menu** (H/HostLobby.tsx, H/HostMenu.tsx)
- "A free couch co-op Jeopardy! game"; "Join on your phone"; "Scan with your camera, or go to" / "and enter"; "Players (N)"; "Tap your buzzer to light up your name"; "Nobody's here yet." "Players will show up as they join"; "Start game" / "Starting" / "Waiting for players".
- "Normal — Standard rules", "Party — Short and easy", "Custom — Your own rules"; "First categories"; "Shuffle"; "Picking categories..."; "Not enough clues from X to Y. Try a wider range"; "No scores yet. Yours could be the first!"
- "Watch another game"; "Use this computer as a player"; "Patch notes"; "You're watching this game. It'll start when the host is ready"; "Click anywhere to turn on sound".
- "End this game for everyone?" / "Stop watching?" with Stay / Leave; "This game has already started. You can change these before the next one"; "Hear the host"; timers named "Buzzing in", "Answering", "Seeing the result".

**TV in play:** "{Name}, pick a clue on your phone!"; "From the year YYYY"; "The category is"; "Know it? Buzz in!"; "x/y players submitted"; "Bet $X"; "$Y if right"; "CORRECT" / "INCORRECT" / "NEEDS MORE DETAIL"; "N CORRECT RESPONSES" / "NO CORRECT RESPONSES"; ", and others..."; "{Name} wins!" / "It's a tie!" / "Game over!" (solo); "Play again".

**Phone, join and lobby:** "Enter the game code from the host's screen" / "Joining game CODE"; "Game code"; "Your name"; "Join game" / "Joining"; "No game has that code. Check the host's screen"; "That name can't be used here. Try another one"; "Couldn't reach the server. Try again in a moment"; "No game yet? Open {host} on a computer or TV to host one"; "You're in!"; "Start the game once everyone's here"; "Waiting for {Name} to start"; "Try your buzzer and watch the TV"; "Draw your signature" / "Edit your signature".

**Phone, playing**
- Buzzer: "Wait for it...", "Buzz when this turns red" (first-time hint), "Too soon!", "Get ready...", "Buzz", "Buzzed!", "Time's up!", "{Name} missed it. Get ready!", "{Name} beat you to it", "{Name} is answering" (P/PlayerBuzzer.tsx:117-130 and after).
- Picker: "Your pick!", hint "Tap an amount. Bigger is harder".
- Answer: "What's your answer?", `No need for "what is" or perfect spelling`, "Submit".
- Wager: "Make your wager", "Anything from $0 to $X", hint "Right, you win it. Wrong, you lose it", "Min" / "Half" / "All in!", "This will count as $X".
- Status (P/PlayerIdle.tsx:79-210): the strings in the state table, plus "Got it!" / "Waiting for everyone else", "You're up!", "Waiting for everyone's answers", "Picking the next clue", "Nobody could bet" / "Everyone needed more than $0", "Here's how everyone did", "Get ready to answer again".
- Appeals (P/ClueDecisionInfo.tsx:72-97): "No answer", " (reversed)", "Reverse", "{n} of {m} votes", "Are you sure? {Name} has earned $X from decision reversals. They will be disqualified from the leaderboard if this decision is reversed", "Yes, reverse it", "Cancel". The opener reads "See {Name}'s answer" / "See your answer" / "See all N answers".
- Header: "2nd of 4", "Tied for 1st of 4", "(away)", "(you)"; "Leave this game?".

**Errors and system:** `Couldn't find a game with the code "X". Check the host's screen and try again`; `Someone in this game is already named "X". Try a different name`; "That name can't be used: {reason}"; "That drawing is too detailed to save. Try something simpler"; "Couldn't find enough clues for a game with those settings. Try a wider range of years"; "Something went wrong. Please try again"; "Something went wrong with that clue. Let's move on" (S/session-utils.ts:607-608); "Your last game has ended"; "That game has ended"; "The server restarted and your game was lost. Sorry about that!" (C/Layout.tsx:141,172,175); "Connection lost. Reconnecting..."; "Getting you back in the game..."; "Oops!" "Something went wrong on this screen, but your game is still going" "Get back in the game"; `You're now watching "X"`; "You're already hosting that game"; "Those custom game settings are invalid"; "Custom settings were saved successfully"; feedback messages (server/api-requests/feedback.ts:33,40,75,80).

### Inferences
- The brand appears as "jparty!", "JPARTY!" (client/index.html:8), "Jparty" and "j-party". The hyphenated form is probably a pronunciation aid for the voice.
- "Reverse" gives sighted players less help than its hidden label, "Wrong call? Vote to reverse the ruling for {Name}" (P/ClueDecisionInfo.tsx:83).
- "Nobody got it" covers both "nobody buzzed" and "everyone missed".

### Gaps
- Credits, patch-note text and individual custom-setting labels were not transcribed.

## How do buzzing, lockout, answering, judging, wagers, appeals, reconnection, late join, spectating and pausing work?

### Takeaway
Buzzing too early costs nothing, and near-simultaneous buzzes are settled by weighted chance rather than speed. There is no pause, skip, kick, or audience role.

### Cited Findings
- **Buzz:** the server ignores buzzes before the open time (S/handle-player-event.ts:512-515). There is no penalty (P/PlayerBuzzer.tsx:53). "Too soon!" appears only while the clue is being read (:54). A press during "Get ready..." does nothing visible (:63-69). Space bar works (:77).
- **Tossup:** the first buzz plays the buzz sound and opens the tossup window (S/handle-player-event.ts:518-538). The winner is a weighted random pick among everyone who buzzed; a winner's weight is then halved and losers' doubled (S/session.ts:1073-1110).
- **Rebuzz:** each player gets one response per clue; after a miss the others get a fresh 5 s window.
- **Typing:** every keystroke is sent (S/handle-player-event.ts:545-558). Unsubmitted text counts at timeout. The TV shows it live for single responders and hides it for All Play and Final (S/public-state.ts:29-37). Limits are 200 characters on the client, 50 on the server; non-ASCII is stripped (server/misc/text-utils.ts:28-46). There is no pass button.
- **Judging:** an exact match is correct at once; otherwise an OpenAI model decides, and timeout means incorrect. Without an OpenAI key only an exact match is correct (server/api-requests/clue-decision.ts:47-75). "More detail" is allowed once in a row, never in All Play or Final, and gives a fresh 15 s with the old text kept.
- **Judging shorthand:** with no OpenAI key (or in debug mode), typing "correct" is ruled correct (server/api-requests/clue-decision.ts:31-34).
- **All Play:** everyone answers and nobody loses money (M/ui-constants.ts:44).
- **Wagers:** minimum $0. Daily Double max is the higher of your score and the round's top clue value; Final max is your score. No entry counts as $0 (S/session.ts:476-501,1203-1214). Only players above $0 play Final.
- **Appeals:** any player can vote; more than half of connected players must agree. A ruling can be reversed once, never in Final, and only until the next clue is picked (S/session.ts:1005-1006,1388-1452; P/ClueDecisionInfo.tsx:12-14,43). Board control does not change. Earning over $2000 from reversals disqualifies a player from the leaderboard.
- **Reconnect:** a stored client ID restores the player and any typed response; the newest connection wins (test: tests/game.test.ts:383). If the picker drops, the pick passes on. The game continues if a responder drops (tests/game.test.ts:367).
- **Late join:** allowed at any time with $0, and a late joiner can buzz on a live clue (S/session.ts:261-270). Names are at most 20 characters, profanity-filtered and unique among connected players.
- **Spectating:** only as an extra host screen through "Watch another game" (S/handle-host-event.ts:180-208); it cannot interact.
- **Pause, skip, kick:** no such socket events exist (sh/socket-constants.ts), and a search for "pause" in server, shared and components found only a comment about speech. The host leaving ends the game for everyone.

### Inferences
- "{Name} beat you to it" can be untrue, since the slower player may win the draw.
- Phones never receive the correct answer (S/public-state.ts:63-64,103-106), so appeal voters must have seen it on the TV.

### Gaps
- No player cap was found (searched MAX_PLAYERS, maxPlayers and numPlayers); behavior with large groups is untested.
- The balance of the random tossup in real play is unknown.

## What sound, music, voice, haptics, animation and accessibility support exist?

### Takeaway
All sound comes from the TV, with a voice host, music and event sounds. A wrong answer has no sound effect even though a file for it ships.

### Cited Findings
- Sound files and lengths (client/src/assets, measured with afinfo): lobby music 151.8 s; game music 121.2, 134.4 and 158.6 s; thinking music 32.0 s; applause 7.2 s; long applause 34.2 s; Daily Double found 3.4 s; correct 4.0 s; incorrect 3.1 s; buzz, clue selected, wager and response submitted 1.0 s each; buzz timeout 0.5 s; final category 1.9 s.
- The incorrect sound is commented out on the server (S/handle-player-event.ts:896) and disabled on the client (M/audio.ts:173).
- Applause plays for a Daily Double, a correct Daily Double (S/handle-player-event.ts:909-911) and a category sweep; long applause at game over (:988).
- Thinking music plays only during the Final response. Game music has a very low base volume of .056 (M/audio.ts:37-43,165-198).
- No music ducking under the voice, countdown ticks or phone sounds were seen in the code read.
- Voices: OpenAI "echo" and "nova" if enabled (server/api-requests/tts.ts:52); otherwise an on-device neural voice that must respond within 2000 ms or fall back (M/local-voice.ts:9); then browser voices. It already corrects pronunciation of Roman numerals, times, fractions and units (M/local-voice-text.ts:61-94). Speed 0.5-2x; four volume sliders.
- Haptics: 50 ms on buzz and practice buzz (P/PlayerBuzzer.tsx:68; P/PlayerPracticeBuzzer.tsx:12), 200 ms when a prompt other than the buzzer arrives (P/PlayerLayout.tsx:109).
- Accessibility: status, timer and alert roles, aria labels, focus outlines (CSS PlayerLayout.css:174-179), reduced-motion support (CSS/index.css:143-153), keyboard buzzing, 50-150% UI scale, four color themes, phone inputs at 16 px or more.
- One-time hints exist for picking, buzzing and wagering (M/hints.ts).

### Inferences
- iPhones likely get no vibration, since the code relies on `navigator.vibrate` with optional chaining and has no fallback. This rests on general knowledge of Safari, not on the repo.
- `enableFullscreen` (M/client-utils.ts:3) has no callers, so fullscreen is not offered. No wake lock was found either, so a TV computer or phone may sleep.

### Gaps
- Loudness balance and voice quality were not listened to. Contrast ratios were not measured.

## Where are the apparent rough edges?

### Takeaway
The biggest gaps are weak TV feedback when money changes, a silent wrong answer, an untimed clue pick, and long idle stretches for players not involved in a wager. Practice buzzer, hints, quick wagers, status text and one-by-one final reveal already exist and should not be proposed as new.

### Cited Findings
**Dead time and idle phones**
- Clue picking has no timer or nudge; an idle but connected picker stalls the game.
- During a Daily Double, others wait through up to 15 s of wagering plus 15 s of answering.
- Final non-participants have nothing to do through wager, clue, response and reveal (P/PlayerIdle.tsx:85-87).

**Missing or misleading feedback**
- "Know it? Buzz in!" is on the TV from the start of ClueTossup, before buzzers open (at least 500 ms, S/session.ts:508-528).
- Pressing during "Get ready..." gives no response (P/PlayerBuzzer.tsx:63-69).
- The TV shows no judging indicator, and onlookers' phones still say "is answering" (P/PlayerIdle.tsx:168).
- When the last eligible player misses, the voice gives only the answer and never says "incorrect" (S/handle-player-event.ts:903-905). With the sound disabled, only the on-screen flip marks the miss.
- The TV never shows who else buzzed or that a tossup was drawn.
- The clue card covers the board footer, so the TV shows no scoreboard when money changes; rank movement animates only on phones.
- Appeals have no TV presence or voice line. The vote count shows only to those who have voted (P/ClueDecisionInfo.tsx:85-86), so others may not know a vote is open.
- Nothing tells a player that unsubmitted text will count.

**TV text size** (em at a 16 px base, no viewport scaling except podiums and auto-fit text; pixel values are my conversions)

| Element | Size |
|---|---|
| Board footer prompt | 1.4em, about 22 px |
| Board scores | at most 1.35em, about 22 px, shrinking with more players |
| Clue year | 1.1em, about 18 px |
| Responder name | 1.2em, about 19 px |
| Lobby muted text | about 16 px |
| Decision label | about 16 px bold |
| Responder's answer | 2em, 32 px |
| Clue text | 1.25-4.5em, 20-72 px |
| Join code | 3.5em, 56 px |
| Timer box | 6em, 96 px (CSS/components/Timer.css:10-11) |

### Inferences
- Text near 16-22 px is probably hard to read from a couch on a 1080p TV. Hosts can raise UI scale to 150%, but must find that setting.
- Highest-value fixes without rule changes: a TV score strip or score change after each ruling, a wrong-answer sound, a pick nudge, a judging state, and an appeal banner on the TV.

### Gaps
- Nothing was rendered, so real legibility, layout overlap and perceived pacing need a playtest on a TV.
