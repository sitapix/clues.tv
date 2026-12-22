# Make JParty's TV carry the show

JParty already has a lot of what makes Jackbox work: QR joining, one job per phone screen, live-typed answers and a one-at-a-time Final reveal. What it lacks is a TV that tells the whole story. When money changes hands, the TV shows the amount but not the standings. A wrong answer makes no sound, nothing says an answer is being judged, and appeals never reach the TV. Fix those first, because they are mostly small and touch every clue. Next, make the TV text bigger, let the host react to what is happening in the game, and make phones and the TV recover better from dropped connections. None of this changes Jeopardy rules. The four ideas that would change rules or timing are in a separate "your call" section.

**How to read the evidence.** File references are things I or the audit read in this branch. Links are published sources. "My take" marks my own judgment. **Nobody ran the game for this report**, so anything about feel, legibility or real timing needs a playtest on your TV. In file references, `host/`, `player/` and `common/` are folders in `client/src/components/`, `misc/` means `client/src/misc/`, and `session/` means `server/session/`.

## Start with these 16 changes, in this order

| # | Change | Size |
|---|---|---|
| 1 | Show scores and the money move on the TV at every ruling | Medium |
| 2 | Give a wrong answer a sound and a spoken "no" | Small |
| 3 | Make "buzzers open" one clear signal on both screens | Small |
| 4 | Show when an answer is being judged | Small |
| 5 | Add an "I don't know" button and a nudge for slow pickers | Small |
| 6 | Make TV text readable from the couch | Medium |
| 7 | Put appeals on the TV | Medium |
| 8 | Make the host react to the game | Medium |
| 9 | Let players at $0 or less play along in Final, unscored | Medium |
| 10 | Show both outcomes on the wager screen | Small |
| 11 | Check the connection when a phone wakes up | Small |
| 12 | Make "Buzzed!" true | Small |
| 13 | Keep screens awake and offer fullscreen | Small |
| 14 | Pause when the TV disconnects | Large |
| 15 | Harden the answer judge | Medium |
| 16 | Let the host remove a player | Medium |

### 1. Show scores and the money move on the TV (medium)
**Now:** scores live in the board footer (`host/HostBoard.tsx:104`), and the clue card covers the whole board (`client/src/style/components/HostRound.css:14-19`). The ruling shows ±$ for one player (`host/ResponderInfo.tsx`), but rank changes animate only on phones.
**Do instead:** keep a slim score strip at the bottom of the clue card. On a ruling, flip the verdict, move the money into that player's score, then slide the order if it changed.
**Why:** in Fibbage, the TV owned the reveals and scores while the phone just showed a logo whenever players should look up ([Windows Central](https://www.windowscentral.com/fibbage-xbox-one-review)). A Jackbox director says they paid "a lot of attention to the timing and order of operations when things are revealed" ([Xbox Wire](https://news.xbox.com/en-us/2024/09/13/how-jackbox-games-took-a-beloved-party-game-and-made-a-new-remote-play-version/)).

### 2. Give a wrong answer a sound and a spoken "no" (small)
**Now:** the incorrect sound ships but is commented out on both sides (`session/handle-player-event.ts:896`, `misc/audio.ts:173`). When the last eligible player misses, the host reads only the correct answer and never says it was wrong (`handle-player-event.ts:903-905`).
**Do instead:** play a short, soft miss sound, and start that last line with "No." The current file runs 3.1 seconds. If you muted it because it dragged, trim it to under a second.
**Why:** half the room is looking at a phone, so the ruling has to be audible. This is my take; I found no published Jackbox rule on miss sounds.

### 3. Make "buzzers open" one clear signal (small)
**Now:** the TV says "Know it? Buzz in!" as soon as the reading ends (`host/ResponderInfo.tsx:57`), but buzzers open at least 500 ms later. Tapping during that gap does nothing at all (`player/PlayerBuzzer.tsx:52-69`). The buzz timer is also yellow the whole time, because the window and the low-time warning are both 5 seconds (`common/Timer.tsx:14`).
**Do instead:** hold the TV prompt until the scheduled open time, then change the TV and the phones together. Show "Too soon!" for early taps in the gap as well. Turn the timer yellow only for the last 2 seconds of a buzz window.
**Why:** on the show, lights beside the board tell contestants when the buzzers are live, and home viewers don't see them ([jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)). You can show everyone. Don't lean on vibration for this or for "your turn", because iPhone browsers don't support it ([caniuse](https://caniuse.com/vibration)).

### 4. Show when an answer is being judged (small)
**Now:** the TV keeps the same clue and answer on screen with no indicator, and other phones still say "{Name} is answering" (`player/PlayerIdle.tsx:168`). The judge call can take 10 seconds before it times out (`server/api-requests/clue-decision.ts:8`).
**Do instead:** freeze the answer, dim the clue, and show "Checking…" on the TV and on onlookers' phones. If it takes more than about 2 seconds, have the host say "Let me check that."
**Why:** Jellyvision, the studio that became Jackbox, had a rule called "Never Let the User Smell the Technology" and hid loading time inside show moments ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)).

### 5. Add an "I don't know" button and a pick nudge (small)
**Now:** Submit is disabled while the box is empty (`player/PlayerResponse.tsx:139`), so a player with no idea holds everyone for up to 15 seconds. Clue picking has no timer or reminder.
**Do instead:** add a quiet "I don't know" button that submits a blank. The server already accepts a blank and rules it incorrect without calling the judge, so scoring stays the same. For picking, have the host call the player by name after roughly 10 seconds. That number is my starting point.
**Why:** two of the published Jack Principles are to make the user aware the program is waiting, and to move on if they take too long ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)). Reviewers of Jackbox's own Job Job complained about waiting for slow players ([Xbox Tavern](https://www.xboxtavern.com/the-jackbox-party-pack-8-review/)).

### 6. Make TV text readable from the couch (medium)
**Now:** sizes are in `em` on a 16 px base that doesn't grow with the screen. By my conversion, the footer prompt and scores are about 22 px, the responder's name about 19 px and the clue year about 18 px. Scores shrink further as players join (`host/HostBoard.tsx:105`), to roughly 14 px with ten. A 150% scale setting exists, but someone has to find it.
**Do instead:** set the host page's base size from the screen height, about 24 px at 1080p, and leave phones alone. That matches your existing 150% setting, so try that first and fix whatever overflows. Then raise anything still under 30 px that people need to read.
**Why:** Microsoft's TV guidance works out to at least 30 px for main text and 24 px for secondary text on a 1080p screen ([Microsoft](https://learn.microsoft.com/en-us/windows/apps/design/devices/designing-for-tv)). Jackbox says many regular players have never opened its settings ([Jackbox](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)), so the default has to be right.

### 7. Put appeals on the TV (medium)
**Now:** the button just says "Reverse" (`player/ClueDecisionInfo.tsx:83`). The vote count appears only to people who have already voted (`:85-86`). Phones never receive the correct answer, and the TV and host say nothing.
**Do instead:** when the first vote lands, show a TV banner with the player's answer, the correct answer and the vote count. Show the count on every phone. If the vote passes, announce it and animate the score fix.
**Why:** unfair judging with no override was the most repeated complaint in the Jeopardy game reviews we found. One reviewer called the missing override "the most annoying omission" ([ATPM](https://www.atpm.com/7.02/jeopardy.shtml)). You have the override; people just can't see it. The show also explains changed rulings on air ([Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)).

### 8. Make the host react to the game (medium)
**Now:** lines have 1 to 8 variants and avoid an immediate repeat. They notice category sweeps and name the leader between rounds, but ignore streaks, comebacks and score gaps (`shared/src/audio-constants.ts`).
**Do instead:** add a small set of lines triggered by game state, and play at most one between clues. Good triggers are a third straight correct answer, a lead change, climbing out of the red, a big Daily Double miss, nobody buzzing, and the gap before Final. Remember used lines across games on that host computer. Streaks need a new counter.
**Why:** Jellyvision called this "the illusion of awareness": respond to what players do, don't do and did earlier. It also found that short functional calls can repeat unnoticed, while memorable jokes wear out fastest ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)). So leave "Correct!" plain and spend your variety on the reactions.

### 9. Let shut-out players play along in Final (medium)
**Now:** players at $0 or less see "You're sitting this one out" (`player/PlayerIdle.tsx:85-87`) and do nothing through the wager, clue, answer and reveal.
**Do instead:** let them type an answer with no wager, then show "Also got it: Sam" after the real reveal. No money moves, so the rule stands.
**Why:** Trivia Murder Party keeps "dead" players answering as ghosts ([fan wiki](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party)). When the third game's demo dropped ghosts, players objected "right away" ([Gamer Social Club](https://gamersocialclub.ca/2026/09/28/interview-with-jackboxs-trivia-murder-party-iii-team/)).

### 10. Show both outcomes on the wager screen (small)
**Now:** the phone shows the allowed range and Min / Half / All in buttons (`player/PlayerResponse.tsx:100-135`), but not where you would end up.
**Do instead:** add one live line under the box: "Right: $6,400. Wrong: $1,600."
**Why:** Jackbox's Timejinx team added "guardrails" after open-ended number guesses "made people anxious" ([Jackbox](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)).

### 11. Check the connection when a phone wakes up (small)
**Now:** returning to the tab resyncs only if `socket.connected` is true (`common/Layout.tsx:123-126`). With 10 + 10 second heartbeats (`server/controller.ts:25`), a dead socket can look alive for about 20 seconds.
**Do instead:** on wake, send a ping that expects a reply within 1-2 seconds. If none comes, force a reconnect. Rerun the clock sync at the same time.
**Why:** developers report that iPhone Safari kills sockets on lock while they still claim to be open ([one example](https://github.com/3ll3d00d/ezbeq/pull/169)). I found no current Apple documentation on it, so test on a real phone.

### 12. Make "Buzzed!" true (small)
**Now:** the phone says "Buzzed!" the moment you tap, whether or not the server heard it (`player/PlayerBuzzer.tsx:63-66`). In your installed Socket.IO version, a buzz tapped while offline is sent before the player is recognised again, so the server ignores it.
**Do instead:** keep the instant feedback, but have the server confirm. If no confirmation arrives, show "Didn't go through. Tap again". Don't queue buzzes while disconnected.
**Why:** Socket.IO buffers offline events by default, and `volatile` events are dropped instead ([Socket.IO](https://socket.io/docs/v4/client-offline-behavior/)).

### 13. Keep screens awake and offer fullscreen (small)
**Now:** there is no wake lock anywhere, and `enableFullscreen` exists but nothing calls it (`misc/client-utils.ts:3`).
**Do instead:** request a wake lock on the TV and phones during a game, and again each time the page becomes visible. Put a Fullscreen button in the TV lobby.
**Why:** wake lock works in current browsers but only over HTTPS ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)). Phones joining through your plain `http://` LAN address won't get it, so show them a "turn off auto-lock" tip.

### 14. Pause when the TV disconnects (large)
**Now:** losing the host only marks it as disconnected (`session/session.ts:201-206`). I saw nothing that stops the timers, so clues can run out with no screen showing them.
**Do instead:** when the last non-spectating host drops, freeze the timers and put "TV disconnected. Hang tight" on phones. Resume from the same point when it returns. Once that works, a manual pause button is cheap to add.
**Why:** since Party Pack 9, Jackbox games "will essentially pause for five minutes" when the host drops ([Jackbox](https://www.jackboxgames.com/how-to-play-party-pack-nine-remotely/)).

### 15. Harden the answer judge (medium)
**Now:** a failed or timed-out judge call counts as incorrect. With no OpenAI key, only an exact match is correct, so one typo loses. There is also a loophole: with no key, typing the word "correct" is ruled correct even outside debug mode (`clue-decision.ts:31-34`). The call sets no retry limit, so by the library's default of two retries a bad connection could take about 30 seconds.
**Do instead:** limit those shortcut words to debug mode and set `maxRetries: 0` today; both are tiny. Then add a simple local typo-tolerant check that runs before the AI and takes over when it fails.
**Why:** Protobowl's open-source checker does this well. It ignores filler words, matches number forms, allows small typos relative to word length, and asks for more when part of a name is missing ([source](https://github.com/neotenic/protobowl/blob/master/shared/checker2.coffee)).

### 16. Let the host remove a player (medium)
**Now:** there is no kick event.
**Do instead:** add "Remove" next to names in the host menu, and keep the removed player's score visible mid-game.
**Why:** Jackbox called kicking "one of our most requested features ever" when it arrived in Pack 9 ([Jackbox](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/)).

**Before trimming any delays, log how long each phase really takes** (small). Cutting 3 seconds of dead air per clue would save about 3 minutes over a 61-clue game. Two places to look first are the 1-second start delay on the browser fallback voice (`misc/audio.ts:493`) and the 3-second minimum after every ruling, including misses where others are waiting to buzz.

## Say it shorter, and say what's true

Jackbox phone copy is usually two to six words: a verb or a status, often naming who everyone is waiting for. Fibbage's submit message is "LIE ENTERED! WAITING FOR OTHER PLAYERS." ([jackbox.tv phone code](https://jackbox.tv/)). JParty's copy is already close. The main problems are lines that can be untrue, lines that mean two things, and mixing "bet" with "wager".

**The "before" text is JParty's current copy. The "after" text is my own suggestion, not a quote from Jackbox or Jeopardy!**

| Where | Before | After | Reason |
|---|---|---|---|
| TV, picking | "{Name}, pick a clue on your phone!" | "{Name}, pick a clue" | Shorter, so it can be bigger |
| TV, before buzzers open | "Know it? Buzz in!" | "Get ready…", then "Buzz in!" when open | It currently shows too early |
| TV, clue year | "From the year YYYY" | "From YYYY" | Shorter |
| TV, waiting | "x/y players submitted" | "3 of 5 locked in" | Sounds like a show, not a form |
| TV, Final | "Bet $X" | "Wagered $X" | One word for one thing |
| TV, All Play | ", and others..." | "+2 more" | Exact |
| Phone, reading | "Wait for it..." | "Listen… buzz when it's red" | Always says what to do |
| Phone, lost the buzz | "{Name} beat you to it" | "{Name} got the buzz" | The winner is a weighted draw, so "beat you" can be false |
| Phone, submitted | "Got it!" / "Waiting for everyone else" | "Locked in" / "Waiting on 2 more" | "{Name} got it!" also means "correct" |
| Phone, being judged | "{Name} is answering" | "Checking {Name}'s answer…" | They have finished answering |
| Phone, nobody buzzed | "Nobody got it" | "No one buzzed in" | Keep the old line for when someone tried and missed |
| Phone, answering | `No need for "what is" or perfect spelling` | `Skip the "what is." Spelling can be close. We'll take what you've typed at zero` | Nothing says unsent text counts |
| Phone, answer button | "Submit" | "Lock it in" | Matches the "locked in" status |
| Phone, wager hint | "Right, you win it. Wrong, you lose it" | "Right: $X. Wrong: $Y" | Real numbers |
| Phone, appeal | "Reverse" | "Wrong call?" | The hidden screen-reader label already says this |
| Phone, appeal count | "{n} of {m} votes" | "{n} of {m} votes to overturn" | Shown to everyone, it needs context |
| Phone, Final at $0 or less | "You're sitting this one out" / "You need more than $0" | "No wager this time" / "Play along for pride" | Goes with change 9 |
| Phone, no Final wagers | "Nobody could bet" / "Everyone needed more than $0" | "No wagers this time" / "Nobody finished above $0" | Consistent word |
| Announcer, pick | "Make a selection {S}." | "{S}, your pick." | Name first gets their attention |
| Announcer, too vague | "That needs more detail. Try again {N}." | "Be more specific, {N}." | Shorter |
| Announcer, last miss | "The correct answer was {A}." | "No. It was {A}." | Says it was wrong |
| Announcer, Final miss | "{N} didn't know it." | "Not this time, {N}." | Kinder |
| Announcer, Final intro | "It's time for final j-party! If you have any money, get ready to wager. You'll be dealing with..." | "Final j-party. One clue, and your wager decides it. The category is..." | Raises the stakes, drops the dig |

Some original lines to start change 8 with:

| Trigger | Suggested line |
|---|---|
| Third correct in a row | "That's three straight for {N}." |
| Lead change | "And {N} takes the lead." |
| Score climbs above $0 | "{N} is back in the black." |
| Nobody buzzed | "No takers. It was {A}." |
| Big Daily Double miss | "That one stings. {N} drops {$}." |
| Slow picker | "{S}, the board's waiting on you." |
| Before Final, second place has more than half the leader's score | "{L} leads by {$}, and that can still be caught." |
| Before Final, runaway | "{L} can't be caught if they wager carefully. Second place is wide open." |

Aim jokes at the clue or the situation, not the player. Jackbox's Brooke Breit describes the goal as making your scene partner look good ([WFDD](https://www.wfdd.org/2025-10-23/how-chicagos-famous-second-city-comedy-club-fueled-blockbuster-party-game-jackbox)).

## Give each screen one job in every phase

The TV runs the shared moment, and the phone handles your private task or tells you who to watch. **Bold is new; everything else already exists.**

| Phase | TV | Phone |
|---|---|---|
| Lobby | QR, code, players, settings, **Fullscreen button** | Join, practice buzzer, signature; one player can start |
| Categories | Full-screen category cards, read aloud | "Here come the categories" |
| Picking | Board, **larger** picker name and scores, **spoken nudge if slow** | Picker: board. Others: who is picking, last answers, **open appeal count** |
| Clue opens | Card grows out of its cell; category and value | Category and value |
| Reading | Clue only, **slim score strip** | Clue and a locked buzzer |
| Buzzers open | **Prompt appears exactly when buzzers open** | Red buzzer at that same instant; **every early tap answered** |
| Answering | Name, signature, live typing, timer | Responder: text box, **"I don't know"**. Others: who is answering |
| Judging | **"Checking…", clue dimmed** | Responder: "Is it right?" **Others: "Checking {Name}'s answer…"** |
| Ruling | Verdict and ±$, **miss sound, score moves in the strip** | Own result in color; others see who got it |
| Appeal | **Banner: their answer, correct answer, votes** | Vote button, **count for everyone** |
| Daily Double | Announcement, category, live wager | Wagerer: range and quick picks, **both outcomes**. Others: who is wagering |
| Final wager and clue | Category, then clue; count of who is in | Wager, then answer; **$0-or-less players type for pride** |
| Final reveal | Lowest score first: wager, response, ruling; **then "Also got it"** | Same beats in text |
| Game over | Winner, podium, Play again | Your place and score |

Showing the clue on phones is a judgment call, and I'd keep it. The 2014 Fibbage kept questions off the phone on purpose, but the current Fibbage 4 phone code has a slot for them ([Fibbage 4 code](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)). It helps anyone who can't read the TV. In a playtest, watch whether people stop looking up.

## How Jackbox builds that feeling

**Joining is almost free.** Jackbox dropped its early phone app because it caused a "collective groan in the room" ([Nintendo Life](https://www.nintendolife.com/features/time-to-laughter-is-like-zero-jackbox-games-ceo-on-quiplash-t-shirts-and-10-years-of-party-packs)). Its join page takes a four-letter code and looks the room up at the fourth letter. One button relabels itself for each case, such as reconnecting or a full game ([join page code](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js)).

**The phone does one thing.** Players draw, pick a button or type ([Built In](https://builtin.com/articles/jackbox-games-design-party-pack)). One tap commits, with no "are you sure?" except for destructive actions. Buttons are big: Trivia Murder Party 2's answers are at least 64 px tall ([stylesheet](https://bundles.jackbox.tv/main/pp6-triviadeath2/assets/CYiT2Bs2.css)). When there is nothing to do, the phone goes dull on purpose. My take is that a boring phone is what gets heads up for the reveal.

**The TV and the voice repeat each other.** The host reads prompts aloud while they are on screen ([Windows Central](https://www.windowscentral.com/quiplash-review)). Since Pack 7 he also reads out the room code ([Jackbox](https://www.jackboxgames.com/new-accessibility-features-in-the-jackbox-party-pack-7/)). JParty could copy that second part cheaply.

**Pacing comes from structure as much as speed.** Fan wikis list many of the games at around 15 minutes ([example](https://jackbox.wiki/wiki/Fibbage_3)). The usual shape is two similar rounds with rising stakes, then a finale with different rules. Jeopardy already has that shape, so your job is presenting it. Teaching happens just before it is needed, which your one-time hints already do. The founder's summary is "Less is More… Do one thing at a time" ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)). That document describes 1990s games, but Jackbox's designers still get described in its terms ([Built In](https://builtin.com/articles/jackbox-games-design-party-pack)).

**Sound marks time, and stillness marks importance.** Jellyvision used countdown music during questions and stopped all on-screen movement before a key spoken line ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)). For JParty, my take is to add a soft pulse in the last few seconds of an answer, and a beat of silence before a Daily Double or Final ruling. Write your own cues; don't copy the show's music.

**The server relays and the phones only draw.** A Jackbox job post confirms that phone-to-game traffic goes through servers it runs ([IGDA Chicago](https://www.igdachicago.com/listings/jackbox-job1)). Community rebuilds suggest the TV game owns the rules, while the server stores small pieces of state with per-player permissions ([jonahbox](https://github.com/e965/jonahbox/blob/HEAD/src/ecast/ws.rs)). JParty runs the rules on its own server and filters what each phone can see, which suits a browser game better because the TV tab can be refreshed. I wouldn't change that. The weak spot is that games live only in memory, so a deploy ends them. Saving snapshots is worth it only if you deploy while people play.

## Your call: four choices that change rules or feel

**Buzzer: weighted draw or true race?** Today the first buzz opens a 750 ms window divided by clue difficulty, so the hardest clues get only 150 ms. A weighted random draw then picks among everyone who buzzed, and winning halves your odds next time (`session/session.ts:590-602,1073-1110`). You did this on purpose, for network fairness and catch-up. The real show is a pure race ([jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)). **I'd go hybrid (medium):** have phones report reaction time from the synced open moment, sanity-check it on the server, let the fastest win, and use your weighted draw only for near-ties of about 30-50 ms. If you keep the draw, raise the 150 ms floor to about 250 ms (small), because a slow connection can miss that window entirely, which is the unfairness you were avoiding. These numbers are starting points, not sourced constants.

**Penalty for buzzing early?** Today it is free. The show locks you out for a quarter of a second ([jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)). **I'd add 250 ms only if you move to a race (small).** In a draw it adds punishment without much meaning.

**Split the 15-second answer window?** The show gives five seconds to respond ([Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)), but typing is slower than talking. You could allow 5 seconds to start typing and 8-10 to finish. **I'd leave it at 15 (medium if you do it)** and add the "I don't know" button first, since blanks are probably where most of the wait is. Your timing logs will show whether that's right. Separately, custom games can't go above 15 seconds, so slow typists have no way to get more time. Jackbox offers an Extended Timers setting for this ([Jackbox](https://jackboxgames.com/blog/accessibility-features-in-the-jackbox-party-pack-10)), and raising your cap would do the same job.

**A clue-pick timer?** Today the picker can take forever. Jellyvision's 1990s trivia game teased you for stalling, then picked for you ([The Jack Principles](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)). **I'd ship the spoken nudge first.** If games still stall, auto-pick a clue at around 25 seconds and make it a setting (small).

## What we couldn't confirm

- **Jackbox timers were mostly not found.** There is no reliable figure for the main Quiplash, Fibbage or Trivia Murder Party timers, or for reveal and score-screen lengths. Time them from gameplay video before copying a rhythm.
- **Jackbox's TV type sizes were not found**, so the size advice rests on Microsoft's guidance.
- **Phone wording and button sizes** come from code Jackbox serves publicly. That proves the text exists, not when it appears.
- **Some protocol details are unconfirmed.** They come from community servers and a third-party mirror of the web client that was patched for private use. No recommendation here depends on them.
- **Fan-wiki facts** (game length, ghosts) are labelled as such and weren't checked in play.

## Conclusion

The Jeopardy rules aren't what's holding JParty back. The server already knows who took the lead, who is on a streak and whose answer is under appeal, or could with one small counter. The room just isn't being told. Most of this list is about saying out loud, on the shared screen, what the game already knows.

Changes 2 to 5 are the best first batch: all small, and together they touch nearly every clue. Then play one full game on a real TV with at least one iPhone, with phase timing logged. That will settle the text sizes, the clue-on-phone question and the answer window better than more research would.
