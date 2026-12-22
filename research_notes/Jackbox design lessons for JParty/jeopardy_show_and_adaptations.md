# Jeopardy! as a show and as a video game: lessons for a couch adaptation

Evidence notes:
- "[snippet]" marks a claim read only in a search-result summary, because the page blocked fetching. Treat these as weaker.
- "[own calculation]" marks figures I computed from the public jwolle1 clue dataset (544,110 clues, Sept 1984 to July 2026).
- Most pages were read through a summarising fetch tool. Check short quotes against the page before publishing them verbatim.
- Rule facts appear so the game can match them. Suggestions under Inferences are presentation only unless tagged **RULE CHANGE**.

## What is the show's rhythm?

### Takeaway
The show gets through up to 61 clues in about 22 minutes, roughly 20 seconds each, because every beat is short and fixed: read, arm, buzz, up to 5 seconds to respond, rule, pick again. Buzzers arm only when the reading ends, and an early press costs a 0.25-second lockout, not the clue.

### Cited Findings
**Structure**
- Each main round has six categories of five clues (30), so a full game is 61 clues with Final. Values are $200-$1,000, then $400-$2,000. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- An episode covers 61 clues in about 22 minutes [snippet]. — [Newser, on Jennings](https://amp.newser.com/story/341632/ken-jennings-reveals-his-secret-sauce-to-jeopardy-wins.html)
- A round ends when the board is cleared or its time expires; expiry is usually signalled by a beep. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Fans report that rounds finish the board more often under Jennings than Trebek, and that Trebek more often added information after clues [snippet; fan observation]. — [TV Insider](https://www.tvinsider.com/1279640/jeopardy-ken-jennings-change-rounds-clues-finished/)
- Recorded clues per round rose from 28.8 and 28.5 (rounds 1 and 2, Nov 2001-2020) to 29.6 and 29.4 (Sept 2022-July 2026). Rounds with all 30 recorded rose from 43% and 36% to 71% and 60% [own calculation]. Caveat: the dataset drops clues that depend on images, audio or video, so it undercounts, and the end of the Clue Crew videos in 2022 may explain part of the rise. — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)

**Clue length** [own calculation] — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)

| Since Sept 2022 | Median words | 90th pct words | Median characters | 90th pct characters |
|---|---|---|---|---|
| Jeopardy! round | 18 | 23 | 101 | 127 |
| Double Jeopardy! | 18 | 23 | 103 | 126 |
| Final Jeopardy! | 20 | 24 | 116 | 131 |

- 98.7% of main-round clues since Sept 2022 are 140 characters or fewer; the longest record is 341. Medians across all seasons are shorter (15 words, about 85 characters).
- Correct responses are short: median 2 words and 10 characters, 90th percentile 3 words and 19 characters (main rounds). Final: median 13 characters.
- 90% of category titles are 26 characters or fewer.

**Buzzer**
- An offstage staff member arms the devices when the host finishes reading. That also lights indicators on both sides of the board, which home viewers do not see. — [jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)
- Pressing early "locks out their signal for a quarter of a second". Contestants are told to keep pressing until their podium light confirms them or the host calls on them. — [jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)
- The first signal wins and that podium lights up. After a wrong response the system re-arms for the others and the board lights come on again. — [jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)
- Waiting for the end of the clue dates from September 1985. Early on, ring-in at any time caused quick guesses and negative scores. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!); [jeopardy.com](https://www.jeopardy.com/jbuzz/behind-scenes/how-does-jeopardy-buzzer-work)
- Ex-contestants remember it differently: one says the lockout is about half a second, another about a second, and one perceived a 1/4 to 1/2 second gap between the last word and the lights. The official 0.25 s should win on the lockout. — [Straight Dope](https://boards.straightdope.com/t/question-on-timing-of-jeopardy-buzzers/393851)
- Buzzer races are decided in tenths of a second: in one live demo a novice improved from 313 ms to 197 ms [snippet]. — [The Ringer](https://www.theringer.com/tv/2019/4/18/18456756/james-holzhauer-jeopardy-winner-alex-trebek-ken-jennings?stream=top)
- Jennings credits success partly to knowing Trebek's reading rhythm from childhood [snippet]. — [Newser](https://amp.newser.com/story/341632/ken-jennings-reveals-his-secret-sauce-to-jeopardy-wins.html)

**Response and Final**
- A contestant has five seconds after ringing in. A wrong or missing response deducts the value and reopens the clue. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Podium lights count down the response time [snippet; forum]. — [Straight Dope](https://boards.straightdope.com/t/the-jeopardy-thread-was-james-holzhauer-contains-spoilers/832696?page=16)
- Final gives 30 seconds, scored by "Think!". Wagers are set during the preceding commercial break. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)

### Inferences
- 22 minutes over 61 clues is about 21.6 s per clue including Daily Doubles, interviews and Final, so ordinary clues run faster than that.
- At 180-200 words per minute (my assumption), an 18-word clue takes 5.5-6 seconds to read. If there is no voice, arm the buzzers from the clue's word or syllable count, not a fixed delay.
- A plausible budget for an uncontested clue: pick 2-3 s, card opens under 1 s, read 5-6 s, buzz under 1 s, response 2-4 s, ruling 1-2 s. This is an estimate, not a measurement.
- The hidden arming light is the biggest thing a home version can show better. Every phone and the TV should change state unmistakably at the same instant.
- Show the lockout as a brief visible "too early" state. Silence reads as a broken button.
- Design the clue card for about 130 characters at full size and shrink only beyond 140.

### Gaps
- No official source for the ring-in window before "time's up", the Daily Double response limit, round length in minutes, or the host's words per minute. A search summary claiming 30 seconds of writing time on Daily Doubles appears to confuse them with Final; do not use it.

## What does the host actually say?

### Takeaway
Host language is short, neutral and functional. The best-documented pattern is the category gloss, one sentence saying what kind of response is wanted. Hosts treat the contestants as the stars, and add colour rarely.

### Cited Findings
**Category introductions (primary evidence)**
- The dataset's comments column records host remarks as categories are read. About 7% of category appearances since 2023 have one (771 of 10,919) [own calculation]. — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)
- Jennings examples: "You'll name the artist." "You name the film." "Each response will be two words." "That sequence will appear in each correct response." "...though you don't have to spell them." (for NATIONAL SPELLING BEE WINNING WORDS). — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)
- Trebek examples: "Each correct response will begin with either an 'A' or a 'P'." "You have to ID the decade for us." "You can get by by giving us the last name only. You don't have to give all three." (3-NAMED AUTHORS). — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)
- Glosses usually name the response type or the wordplay constraint. A few are jokes ("Yep, had to be...", for YOU BEST NOT MISS). — [jwolle1 dataset](https://github.com/jwolle1/jeopardy_clue_dataset)

**Rulings**
- A response that is not wrong but too vague gets extra time for a more specific one. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Example: "Adams" was prompted for more; the follow-up was ruled wrong and an opponent's "John Quincy Adams" accepted [snippet]. — [AOL](https://www.aol.com/entertainment/confusing-jeopardy-judges-leave-viewers-121900005.html)
- Question form: in the first round a lapse costs nothing and the host gives a reminder. In Double Jeopardy! and on Daily Doubles it is enforced, though contestants may fix it before the ruling. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!). J! Archive adds that Double Jeopardy! lapses are ruled wrong without a prompt. — [J! Archive](https://www.j-archive.com/help.php)
- Misspelling or mispronunciation is not penalised unless it adds or removes a sound or syllable. — [J! Archive](https://www.j-archive.com/help.php)
- Reversed rulings are corrected at the first opportunity, usually the start of a segment, and the host explains the change. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Contested rulings draw complaints about inconsistency and lack of transparency [snippet]. — [AOL](https://www.aol.com/entertainment/confusing-jeopardy-judges-leave-viewers-121900005.html)

**Transitions and Final**
- The returning champion picks first; afterwards the last correct responder picks. The lowest scorer opens Double Jeopardy!. — [J! Archive](https://www.j-archive.com/help.php)
- The host announces the Final category at the end of Double Jeopardy!, then comes the break for wagers. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Trebek's Final read in the 2020 GOAT match: "He has 272 speeches, the most of any non-titled character in a Shakespeare tragedy. You have 30 seconds. Good luck." — [NHPR/NPR](https://www.nhpr.org/2020-01-16/jeopardy-crowns-its-greatest-champion-of-all-time)
- Final responses are revealed in order of pre-Final score, lowest to highest. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- The host confirms the first correct response when it appears, usually with brief context, and gives the answer himself only if all miss [snippet]. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)

**Style guidance**
- Trebek's rule, per Jennings: "The host is not the star of Jeopardy!" [snippet]. — [AOL](https://www.aol.com/alex-trebeks-jeopardy-hosting-advice-183626254.html)
- Trebek had a sports announcer's sense of timing, staying out of the way while momentum built. — [The Ringer](https://www.theringer.com/2020/11/10/tv/alex-trebek-jeopardy-answers-in-the-form-of-questions-book-excerpt)
- He knew "You've disappointed daddy" was a tone he struck, and disliked timid Daily Double wagers and hopping around categories. — [Mental Floss](https://www.mentalfloss.com/entertainment/game-shows/alex-trebek-knows-he-sometimes-sounds-disappointed-dad-jeopardy). He said he was "not particularly proud" of the tone [snippet]. — [NPR](https://www.npr.org/2020/07/21/892040156/alex-trebek-is-here-to-tell-you-the-answer-is)

### Inferences
- Use the show's vocabulary: "clue", "response", "correct response", "select", "wager", "ring in". Avoid "question", "guess", "bet", "submit".
- Add an optional one-line gloss under a category title when it is wordplay ("Each response begins with A or P"). It is authentic and prevents confusion.
- Sample lines in the show's register (mine, not quotations):
  - Pick: "Dana, select a clue."
  - Too vague: "Be more specific."
  - Wrong: "No. Anyone else?"
  - Nobody rang in: "The correct response: What is Lisbon?"
  - Forgotten phrasing, round one: "Correct. Remember your phrasing."
  - Double Jeopardy!: "Sam is in third, so Sam selects first."
  - Final: "30 seconds. Good luck."
- Keep rulings to a word or two and vary them lightly. Save humour for the lobby, a clue nobody gets, a big wager and Final, and aim it at the situation rather than the player.
- When a typed response is accepted despite a typo, show the canonical response. When it is rejected, show both side by side.
- Announce host corrections openly with the score change, as the show does.

### Gaps
- No transcript found that documents stock lines for right or wrong rulings, Daily Double reveals, recaps or wager reveals. Lines commonly associated with the show should be checked against episode video.
- No written style guide from producers, and no Clue Crew guidance on delivery, was found.

## How is the show staged visually and sonically?

### Takeaway
The stage does one thing at a time, and the clue owns the screen while it is live. Sound is a small set of fixed signals: board fill, Daily Double, time expired, "Think!". The show removed its buzzer sound because it distracted viewers.

### Cited Findings
**Visual**
- The board went from pull cards to individual monitors (1984), a projection wall (2006), 36 flat panels (2009) and one electronic screen (season 41, 2024). — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Season 41 also added a Final Jeopardy! monitor with a glowing gold frame [snippet]. — [TV Insider](https://www.tvinsider.com/1156941/jeopardy-new-set-changes-season-41)
- From 1985 to 1997 the first round used blue backgrounds and later rounds red. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Clues "fly" out of their monitor to fill the screen, and by 1986 the Daily Double logo did too [snippet]. — [TV Tropes](https://www.tvtropes.org/pmwiki/pmwiki.php/Jeopardy/TropesEToO). From season 3 the logo flips vertically into place [snippet; fan wiki]. — [Jeopardy! History Wiki](https://jeopardyhistory.fandom.com/wiki/File:IMG_2339.PNG)
- Finalists write on a light-pen display. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!). Partitions go up between lecterns for wagering [snippet]. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)

**Sound**
- A ring-in sound played before 1985; Trebek said it was "distracting to the viewers". — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- Several 1980s effects survive, including the "lasery" Daily Double sound. The old board-fill sound was replaced in 2009 by something "more modern and airy", and Lisa Broffman says "we miss it". — [Twenty Thousand Hertz](https://www.20k.org/episodes/jeopardy)
- "Think!" began as a lullaby; Griffin changed the melody and sped it up. The original had a metronome tick marking the countdown, and Broffman regrets its absence from the 2008 version. — [Twenty Thousand Hertz](https://www.20k.org/episodes/jeopardy)
- The main theme has been a version of "Think!" since 1984. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!_theme_music)

### Inferences
- Let the clue expand from its own cell so everyone sees where it came from. Hide or dim the board and scores while it is being read.
- Leave the reading phase nearly silent and keep music for the lobby, board fill, Daily Double and Final.
- A couch game can justify a ring-in sound, since players look at phones. Keep it short, perhaps one tone per player.
- Give Final its own look and a 30-second cue with an audible pulse, so players typing on phones can feel time passing without looking up.
- Do not copy the show's music, sound effects or logo. "Think!" is a commercial composition; write original cues with the same function.

### Gaps
- No source for exact fonts, colours, animation lengths or board-fill duration. Trade coverage at NewscastStudio blocked fetching.

## How have adaptations handled the hard parts?

### Takeaway
No adaptation has solved answer entry. Multiple choice is reliable but feels less like Jeopardy!, speech is authentic but unreliable, and typing is accurate but too slow for the show's timer. The best precedent is an old PC version: free typing, automatic "What is...", a longer adjustable timer and a spelling-tolerance slider. Its reviewer's top complaint was having no override.

### Cited Findings
| Game | Buzz | Response | Judging and other |
|---|---|---|---|
| PC/Mac CD-ROM, reviewed Feb 2001 | Keyboard keys, only after the clue is read and the lights come on; ring-in window 2-8 s | Typed; "What is..." added automatically, articles omitted; 5, 10 or 20 s | Spelling slider from loose to strict; "be more specific" prompt; no override. [ATPM](https://www.atpm.com/7.02/jeopardy.shtml) |
| Ubisoft PS4/Xbox One, 2017 | Buzzing before the timer starts temporarily disables the buzzer [snippet]. [Windows Central](https://windowscentral.com/jeopardy-review) | Pick from three responses | Short-game and family modes. [Player.One](https://www.player.one/wheel-fortune-jeopardy-ps4-review-party-game-122534) |
| Jeopardy! World Tour, mobile | No buzzer race, per one store reviewer [snippet]. [App Store](https://apps.apple.com/app/id1096884447) | Multiple choice [snippet] | Pay-to-enter economy, power-ups. [App Store](https://apps.apple.com/app/id1096884447) |
| Jeopardy! PlayShow, 2020 | Phone | Speech, typing as fallback | Real episodes; TV contestants pick the clues; score compared with theirs. [AV Club](https://avclub.com/jeopardy-playshow-is-an-okay-video-game-but-a-great-w-1846093345). Up to three local players. [Video Chums](https://videochums.com/review/jeopardy-playshow) |
| Weekend's licensed TV game | Not established | Spoken into remote or phone [snippet; vendor]. [Weekend](https://www.weekend.com/post/games-like-jackbox-on-roku) | 5-second response; Final spelling must be phonetically correct. [Weekend](https://www.weekend.com/post/jeopardy-rules) |
| Factile, classroom | Any device by link; numbered buzz order | Moderator judges | Pointer moves to the next team after a miss. [Factile](https://www.playfactile.com/blog/why-we-built-buzzer-mode/) (vendor claims) |
| Protobowl, quizbowl | Space bar or mobile button, during the reading | Typed | Automatic accept, prompt or reject. [Source](https://github.com/neotenic/protobowl) |

**Typed-answer judging in detail**
- Protobowl's checker returns accept, prompt or reject. It strips accents and punctuation, ignores filler words, compares stems, and accepts a word when edit distance divided by the shorter word's length is 0.25 or less. It maps number forms (three, third, iii, 3) and nicknames (Bill, William). — [checker2.coffee](https://github.com/neotenic/protobowl/blob/master/shared/checker2.coffee)
- Missing one required word of a multi-word answer usually returns "prompt", not "reject". Responses padded with too much unrelated text are rejected, including text copied from the question. — [checker2.coffee](https://github.com/neotenic/protobowl/blob/master/shared/checker2.coffee)
- Its timings: 5 s to buzz after the text ends, 8 s to type, 10 s after a prompt. Text is revealed by syllable count, with the speed set per room. — [room.coffee](https://github.com/neotenic/protobowl/blob/master/shared/room.coffee)
- NAQT's Buzzword allows one typo per word, or a phonetic equivalent, unless it could be another plausible answer: "phrotons" fails for photons because it may mean protons [snippet]. — [NAQT](https://naqt.com/buzzword/judging.jsp)

**Classroom and moderated play**
- Factile says that without a real buzzer "the fastest talker won, not the fastest thinker", that tools showing no buzz order left hosts guessing, and that some dropped devices in the final round, losing its drama. — [Factile](https://www.playfactile.com/blog/why-we-built-buzzer-mode/) (vendor claims)

**Players far behind, wagers, length**
- The show's own catch-up tools: the lowest scorer picks first in Double Jeopardy!, and a trailing player may wager up to the round's top clue value on a Daily Double. The minimum is $5. — [J! Archive](https://www.j-archive.com/help.php)
- Players at $0 or below after Double Jeopardy! do not play Final. — [Wikipedia](https://en.wikipedia.org/wiki/Jeopardy!)
- A runaway means second place has less than half the leader's score. — [J! Archive](https://www.j-archive.com/help.php)
- Ubisoft handled length with toggleable short games, plus six-clue Daily Challenges. — [Player.One](https://www.player.one/wheel-fortune-jeopardy-ps4-review-party-game-122534)

### Inferences
- Keep the 5 seconds for **starting** to respond, then allow about 8-10 seconds to finish typing. Typing is slower than speech, so this keeps the rule's intent, but it is a timing adaptation the user should choose knowingly.
- Print "What is" / "Who is" as a fixed prefix on the phone, so phrasing is satisfied without extra typing. If players type it themselves, warn in round one and enforce later, as the show does.
- Judge in three states: accept, "be more specific", reject. Never reject silently for a missing first name.
- Scale typo tolerance to word length, be strict on numbers and short words, and block near-misses that match another real answer.
- Give the host or the room a one-tap "accept it" override with automatic score repair. Complaints about unfair judging recur across two decades of these games.
- On the wager screen, show the allowed range, quick picks ($5 minimum, clue value, half, all) and the resulting score either way. Name "True Daily Double" for an all-in.
- Before Double Jeopardy! and Final, say what is still possible ("Sam can still catch Dana"). In a runaway, turn the attention to second place or a clean finish.
- **RULE CHANGE:** letting players at $0 or below play Final, a shortened board, multiple choice, and removing deductions all alter the game. If offered, make them labelled house rules, off by default. Non-scoring participation (locking in a Final response for pride) keeps them involved without a rule change.

### Gaps
- Not verified: how the PC version's typo slider worked internally, how the Ubisoft game showed wagers, and who developed the 2001-era Mac title.
- Nothing reliable on JeopardyLabs' buzzer, scoring or player opinion. GameSpot's review of Jeopardy! 2003 blocked fetching.

## What do reviewers and players praise and criticise?

### Takeaway
Praise goes to faithful structure, real clues and show atmosphere. Criticism falls on unreliable input and judging, missing personality, repeated clues and monetisation. Faithful rules alone do not feel like the show.

### Cited Findings
**PlayShow**
- AV Club called putting real episodes in a game a "rousing success", but judging "a dice roll": speech sometimes "doesn't register what you're saying at all", and sometimes shows nonsense and accepts it anyway. — [AV Club](https://avclub.com/jeopardy-playshow-is-an-okay-video-game-but-a-great-w-1846093345)
- Video Chums (6.7/10) liked the format but criticised glitches, overlapping text and the three-player cap. It says typing requires being "super-quick". — [Video Chums](https://videochums.com/review/jeopardy-playshow)
- Metacritic users (Xbox One, 1.8 from five ratings): "the timer counts down just as fast for speech or text entry"; "half the time, it won't even recognize that the answer you spoke is correct." — [Metacritic](https://www.metacritic.com/game/xbox-one/jeopardy!-playshow/user-reviews). Very small sample.

**Ubisoft**
- Gaming Age (C) called it "the blandest version", with "no Trebek, no personalized players, no cheering crowds"; the reviewer's wife lost interest about halfway through a game. — [Gaming Age](https://gaming-age.com/2018/01/jeopardy-review-ps4-xbox-one/amp/)
- Player.One praised the fast loop and Daily Challenges, but said multiple choice feels "less like Jeopardy!" and disliked repeats caused by unlockable categories. — [Player.One](https://www.player.one/wheel-fortune-jeopardy-ps4-review-party-game-122534)

**World Tour**
- 4.3 out of 5 from 88K ratings. Praised as shared family play; criticised for redundant or repeated clues, wrong answers and spelling errors in the data, errors, opponents that seem fake, and paying to play. — [App Store](https://apps.apple.com/app/id1096884447)

**PC/Mac CD-ROM**
- Praised for excellent sound and faithful reproduction. Criticised for rejecting correct responses such as "Jules Verne", a "be more specific" prompt that trapped the player in a loop, and an unskippable intro. "The most annoying omission is the inability to override an incorrect decision." — [ATPM](https://www.atpm.com/7.02/jeopardy.shtml)

### Inferences (ranked by strength of evidence)
1. Fair, transparent judging with an override. It is the most repeated complaint, across typed and spoken games.
2. A response timer that suits the input method.
3. Presence: player names, signatures, reactions and a host voice in the writing. Their absence made a correct ruleset feel generic.
4. No repeated clues for a returning group, and a way to flag bad clue data.
5. Everything skippable after the first viewing.
6. Reliable reconnection when a phone drops.

### Gaps
- The evidence leans on a few reviews and small user samples. Steam reviews and a critic consensus were not found, and no independent review of Weekend's current licensed game turned up.
