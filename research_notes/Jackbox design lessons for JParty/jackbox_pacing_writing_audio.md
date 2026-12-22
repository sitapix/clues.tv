# How Jackbox Games paces, writes and scores its party games

**Source key (reliability)**
- **[JP]** = *The Jack Principles*, Harry Gottlieb, Jellyvision, 1997/98 (archived company PDF, text read in full except short passages; PDF pages carry an Oct 2000 stamp). Primary. "YDKJ" quotes in it describe the 1990s CD-ROM games, not current Party Packs. URL: https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF
- **[CODE: game]** = strings read on 2026-12-22 in the phone-controller JavaScript that jackbox.tv serves publicly. Primary for exact wording. Caveat: a string being in the code does not prove when, or whether, it is still shown. Host-screen text and host voice lines are NOT in these files.
- **[WIKI]** = fan wiki (Fandom or Jackboxpedia). Use for rules and timings only, with that label.
- Everything under "Inferences" is the researcher's reasoning, not sourced fact.

## 1. How are rounds structured and escalated, how long are games, how long are timers, and what happens on early finish or time-out?

### Takeaway
Games are listed at about 15 minutes, run as two similar rounds with doubled stakes, then a finale with different rules. Trivia answer windows run 20 s in YDKJ, 12 s in the Trivia Murder Party 2 (TMP2) finale and 5 s for rapid items. No reliable published figures were found for the main Quiplash or Fibbage writing timers.

### Cited Findings
**Length**
- Quiplash, Quiplash 3, Fibbage 3, Trivia Murder Party (TMP), TMP2 and YDKJ: Full Stream are each listed at 15 minutes [WIKI] — [Quiplash 3](https://jackbox.wiki/wiki/Quiplash_3), [Fibbage 3](https://jackbox.wiki/wiki/Fibbage_3), [TMP2](https://jackbox.wiki/wiki/Trivia_Murder_Party_2), [Full Stream](https://jackbox.wiki/wiki/You_Don't_Know_Jack:_Full_Stream)
- Fandom lists TMP and TMP2 at 15-20 minutes [WIKI] — [TMP](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party), [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2)
- 1990s YDKJ offered a 7- or 21-question game — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF). The 2011 game was cut to 10 questions plus the Jack Attack [WIKI] — [YDKJ 2011](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack_2011)

**Timers that could be found**

| Game / moment | Time | Source |
|---|---|---|
| YDKJ 2011 multiple choice | 20 s, starting only "once the question has been completely presented" | [Wikipedia](https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(2011_video_game)) |
| YDKJ 2011, a "screwed" player | 5 s | [Wikipedia](https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(2011_video_game)) |
| YDKJ: Full Stream question | 20 s; wiki wording on extended timers is garbled | [WIKI](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack:_Full_Stream) |
| Full Stream Dis or Dat, per item | 5 s (10 s with extended timers) | [WIKI](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack:_Full_Stream) |
| TMP2 final-round question | "reduced to 12 seconds" without extended timers | [WIKI](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2) |
| TMP math minigame | 30 s | [WIKI](https://jackbox.wiki/wiki/Trivia_Murder_Party) |
| TMP2 Escape Room | 45 s | [WIKI](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2) |
| TMP3 (early access) flashlight placement / marshmallows / hand shadows | 10 s / 30 s / 45 s | [WIKI](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_3) |

- In YDKJ 2011 the timer also sets the stake: $1 per 0.01 s remaining, won or lost [WIKI] — [YDKJ 2011](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack_2011). Full Stream dropped this: a flat $1,000 right or wrong, and $1,000 lost for not answering; $2,000 in round 2 [WIKI] — [Full Stream](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack:_Full_Stream)

**Round shape and escalation**
- YDKJ "pulls the audiences' attention through the program in part with the anticipation of a climatic final round" (sic) — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- YDKJ: Full Stream has two rounds of five questions, then the Jack Attack. Special question types are mostly held for the second half [WIKI] — [Full Stream](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack:_Full_Stream)
- Quiplash: two rounds of two prompts each, round 2 point values doubled, then a finale where everyone answers the same prompt (Quiplash 3 instead asks for three answers) [WIKI] — [Quiplash](https://jackboxgames.fandom.com/wiki/Quiplash); the base structure is confirmed by [Built In](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)
- Fibbage 4's final round shows two questions that share one lie, with a 1,000-point bonus if it works on both [WIKI] — [Fibbage](https://jackboxgames.fandom.com/wiki/Fibbage_4)
- TMP2 caps the elimination phase: after 9 questions the host says it is "checkout time" and forces a last-survivor game, then the finale [WIKI] — [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2)
- TMP's finale is a visual race instead of a scoreboard. The living player starts 14 spaces from the exit and most ghosts 21, with the top three ghosts 3, 2 and 1 spaces ahead of the rest [WIKI] — [TMP](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party)

**Everyone finishes early**
- In TMP2's finale, players pressing "submit" end the timer early [WIKI] — [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2)
- In Party Pack 2, turning on "Audience Timers" makes Fibbage 2's answer timer "always run to zero", which implies it normally ends early [WIKI] — [Jackboxpedia](https://jackbox.wiki/wiki/The_Jackbox_Party_Pack_2)
- Quiplash reveals begin when all answers are in or the timer runs out [WIKI] — [Quiplash](https://jackboxgames.fandom.com/wiki/Quiplash)

**Someone runs out of time**
- Principle 8: "Pause, Quit or Move On Without the User's Response If It Doesn't Come Fast Enough." The reason given: "Ultimately the only way to truly insure pacing is to force the user to participate within a time frame." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- YDKJ, slow category pick: the host says something like "This isn't rocket science! How 'bout this one?" and the program picks. The game can play on with nobody there, and a late arrival "can jump right in and start playing instantly" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- TMP2's finale scores whatever is selected when time expires, even without a submit [WIKI] — [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2)
- Tee K.O. 2 fills a blank drawing with one of "hundreds of drawings made by Jackbox employees" — [Jackbox, Tim Sniffen](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)
- Quiplash: with no answer, the opponent gets the points by default [WIKI] — [Quiplash](https://jackboxgames.fandom.com/wiki/Quiplash). Quiplash 3 offers a canned answer: "Stuck? Try a safety quip" — [CODE: Quiplash 3](https://jackbox.tv/)

### Inferences
- For a Jeopardy game: start the visible countdown only after the clue has been fully read, end it as soon as all eligible players have acted, and treat a selected or typed but unsent answer as submitted at zero.
- Every wait should have a default: auto-pick a clue if the picker stalls, default an unset wager. Say so in voice.
- Jeopardy already has this escalation (doubled round 2, different-rules finale), so the opportunity is in presenting it, not in changing the rules.

### Gaps
- **Quiplash and Fibbage main timers: no reliable published figure found**, despite several searches. Figures seen elsewhere should not be used without timing the game directly.
- TMP main-question timer, YDKJ Jack Attack timing, and seconds spent on intros, reveals and score screens were not found. These need stopwatch measurement from gameplay video.

## 2. How do these games remove dead time, keep losers involved, build suspense in reveals and handle scores?

### Takeaway
Jackbox gives one small task at a time, hides technical waits inside show moments, and gives eliminated or trailing players a real path to win. The published evidence is strong on dead time and catch-up, thin on reveal choreography.

### Cited Findings
**Dead time**
- The eight pacing principles, verbatim: "1. Give the user only one task to accomplish at a time 2. Limit the number of choices the user has at any one time 3. Give the user only meaningful choices 4. Make sure the user knows what to do at every moment 5. Focus the user's attention on the task at hand 6. Use the most efficient manner of user input 7. Make the user aware that the program is waiting 8. Pause, quit or move on without the user's response if it doesn't come soon enough." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "Here is the ironic secret to this new form of interactivity: Less is More. Give the user fewer choices. Give them less control. Keep the graphics sparse. Do one thing at a time." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "The user should never feel like she is waiting for anything"; the rule is named "Never Let the User Smell the Technology". Worked example: the Jack Attack needed 3¾ s of loading. They froze the screen with a church bell and thunder (about 2¼ s), tore the screen away to black, then played an approaching whizz over the last 1½ s, ending in the logo exploding on. Five seconds was called "an eternity". Goal: "make it look like it was planned that way all along." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- YDKJ considered letting players choose each question's value and cut it, because the extra step "would have slowed the pacing" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- YDKJ 2011 moved from buzzing in to everyone answering simultaneously [WIKI] — [YDKJ 2011](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack_2011). The A.V. Club said the gameplay change "minimizes blowouts and keeps the pace brisk" — [via Wikipedia](https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(2011_video_game))
- CCO Allard Laban: "The games are kind of constructed in a way where we pull you along, and you've got something to do, and we will react to it, but it's not [a stressful experience] where you're juggling a lot of different things at the same time." — [Built In](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)

**Keeping losers involved**
- TMP: dead players keep answering as ghosts, and a ghost who catches the living player in the finale steals the body and can win. Ghosts get three options per category against the living player's two, so they can move further [WIKI] — [TMP](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party)
- Simplicity won: "We had so many crazy complicated ideas for how the TMP ghosts could 'steal' back the life force if they take the lead, but just couldn't get it to work. That being said, the simple swap we ended up with was probably the best choice for keeping things paced well." (Dave Innis, art director) — [Jackbox](https://jackboxgames.com/making-the-jackbox-party-pack-3)
- TMP3's demo removed ghosts "to make the gameplay a bit more streamlined"; players objected "right away" and the team pursued restoring them — [Gamer Social Club interview, Sept 2026](https://gamersocialclub.ca/2026/09/28/interview-with-jackboxs-trivia-murder-party-iii-team/)
- YDKJ: Full Stream gives "screws" (attacks on others) only to the lowest scorers [WIKI] — [Full Stream](https://jackboxgames.fandom.com/wiki/You_Don't_Know_Jack:_Full_Stream)
- Quiplash 3, odd-numbered games: a last-placed player after round 2 faces the host character directly in the finale [WIKI] — [Quiplash](https://jackboxgames.fandom.com/wiki/Quiplash_3)
- Fibbage has a second way to win: "likes" are tallied for a separate "Thumbs Cup" [WIKI] — [Fibbage](https://jackboxgames.fandom.com/wiki/Fibbage)
- Timejinx director Spencer Ham: they added guardrails after wildly different scores "made people anxious when guessing", "to ensure nobody could lose on one question alone" — [Jackbox](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)

**Reveals and suspense**
- Before a spoken-only setup, "all movement on the screen stops" and the host says "O.K. now listen up!" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- TMP2 adds a late obstacle: once the leader is within 2 spaces of escape, a barrier appears that needs all three answers right [WIKI] — [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2). A TMP3 previewer said a similar final hurdle "adds tension" — [CGMagazine via Yahoo](https://tech.yahoo.com/gaming/articles/jackbox-games-trivia-murder-party-130000744.html)

**Scores**
- YDKJ's host reviews scores after every game by margin (landslide, decent, thin): "Well, that was a squeaker. But Player One, you edged out Player Two for the win. Nice job." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- After the Jack Attack he comments on the story before the numbers: "Player 2 you were horrible until that last one! Let's see if it ruined your score!" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- TMP2 shows the audience's score only once, just before the finale [WIKI] — [TMP2](https://jackboxgames.fandom.com/wiki/Trivia_Murder_Party_2)

### Inferences
- Score updates should tell a story (lead change, squeaker, comeback) and stay short. Reserve the full standings for round breaks and keep running scores passive.
- For Jeopardy, keep locked-out or trailing players busy without changing scoring: show them the clue, let them follow who buzzed, and refer to them by name in commentary. Before Final, frame it as "still winnable", with the actual gap.
- Freezing motion and music before the ruling or the last Final reveal is directly supported by the "movement stops" technique.

### Gaps
- No developer source gives reveal durations, order rules or score-animation lengths.

## 3. How do tutorials work: length, skipping, teaching during play?

### Takeaway
Teach just before the moment of need, remind only when behaviour shows the rule was missed, and shorten automatically for repeat players. Modern Jackbox adds a VIP skip button and a Skip Tutorials setting.

### Cited Findings
- "Give instructions just before they are to be used: 'Just-in-Time Instructions.'" YDKJ explains Gibberish, Dis or Dat and Jack Attack only when that question type is about to appear — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Teaching from the mistake: testers kept pressing answers before buzzing, so the host says "Gotta Buzz-In First!" and, on a repeat, "Hey, I said BUZZ IN!" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Reminder at a break if a feature is unused: "Hey, none of you used your screws! Next round I want to see you guys start screwing each other! Remember: Buzz-in and hit the 'S' key..." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Length benchmark: the Jack Attack instructions took "up to 18 seconds", described as "rather long". They were skippable, and shortened automatically on a second consecutive game — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Gottlieb called the "Press spacebar to skip instructions" option "the one annoying break with The Jack Principles in the game", because the program should decide from play history — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- The host may keep explaining after input opens, but should stop once the player starts — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "If the user has a choice of some type of interaction, make sure the choice is actually on the screen" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Today: from Pack 6 (and some earlier games) most tutorials are skippable; the prompt is usually in a bottom corner, and the VIP (first to join) gets the button on their phone — [Jackbox](https://www.jackboxgames.com/blog/responding-to-your-questions-from-the-jackbox-customer-survey)
- A Pack 8 game's "Skip Tutorial Mode: Skips the tutorials before gameplay moments, intro still needs to be skipped manually" — [Jackbox](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)
- Dodo Re Mi's audio sync step was designed to feel "simple and almost like a ritual before you play" — [Jackbox](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)

### Inferences
- Split Jeopardy teaching into beats of a line or two: buzzing at the first clue, phrasing at the first answer, wagering at the first Daily Double, Final rules at Final. Skip a beat if everyone in the room has already done it.
- Early or locked-out buzzes are the natural trigger for a corrective line, the same case as "Gotta Buzz-In First!".

### Gaps
- No measured lengths for current Party Pack tutorials.

## 4. How does the host write and perform? What did the YDKJ team publish?

### Takeaway
The host's job is to create "the illusion of awareness": react to what this player just did, failed to do, or did earlier, with enough variation that nobody hears a repeat. The Jack Principles spell out when to use custom lines, when generic ones, and how many variants.

### Cited Findings
**What to react to**
- "Specifically Respond with Human Intelligence and Emotion to: 1. The user's actions 2. The user's inactions 3. The user's past actions 4. A series of the user's actions 5. The actual time and space that the user is in 6. The comparison of different users' situations and actions" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- How to keep it up: intimate dialogue; characters behave appropriately while the user is interacting; dialogue never seems to repeat; awareness of the number of users and of gender; seamless performance; no character present when input cannot be evaluated — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)

**Example lines (all from [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF))**
- Wrong, custom: "Jabbar? Played for the Lakers. Wore funny glasses. But he was the center, not the forward."
- Wrong, custom: "Dino didn't belong to George Jetson. You are in a serious time-warp."
- Wrong, generic: "Nice try. But trying doesn't count for much when you fail." / "Uh...sorry, that's not gonna do it."
- Idle, caustic: "Hey, Player 2! Wake the hell up and give me your name!" Idle, gentle: "Forgive me, but I was asking if you could type in your name for me..."
- Interrupted when the player finally types: "AH! Well, thank you...finally."
- Never took part: "Player 3, what the hell happened to you?! Did your fingers atrophy? Let's see the final scores!"
- Solo player with a wash: "What a total waste of time! You were completely mediocre! Let's see your final score!"
- Group size: "Hey you two, how you doing? Welcome to the show." / "We've got a trio, a triad. Nice to have all of you here." / "Playing all alone today? That's all right, I'm all alone too."

**Avoiding repetition**
- Vary the same fact: "...$2000 bucks for a right answer" / "...Two grand for this one" / "...2000 big ones for this question" / "...and you'll pocket 2K for getting it right" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Not everything needs variants. "Player Three!" and "Player Three, go for it!" were the only two lines for a buzz-in, and might be heard fifteen times a game unnoticed, because they are short, unmemorable, plainly delivered and land at a moment of excitement — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Memorable jokes wear out fastest. YDKJ had "dozens of variations" of generic wrong-answer lines, sized so a regular player would be "unlikely to hear the same variation more than once every couple of weeks" — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Scale: YDKJ XL had nearly 10,000 audio files; one 21-question net-show game used about 300-350 — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- In 2011 the editor organised the material specifically to "avoid repeating jokes", and writers were "constantly punching up each other's dialogue" (Phil Ridarelli) — [Game Developer](https://www.gamedeveloper.com/game-platforms/q-a-jellyvision-insists-i-you-don-t-know-jack-i-again)

**Callbacks, and their limit**
- Players sometimes missed callbacks "because they didn't remember what they had done". The fix was to make the first reaction bigger, make the callback more blatant, or drop it — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)

**Speaking style**
- "The most important word in a jellyvision program is 'YOU.'" Avoid "folks out there"; speak as if in the room — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "The star of the show is not on the screen; the star of the show is sitting in front of it." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- After asking a question the host "should be quiet and wait"; prodding starts only if the response is slow — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- When a free-form answer can't be judged, acknowledge it neutrally or take the host out of the moment, instead of faking a reaction — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)

**Hosts and tone**
- Cookie Masterson is voiced by Tom Gottlieb; his personality "is based on our writing... which, in turn, is based on his performance" — [Game Developer](https://www.gamedeveloper.com/game-platforms/q-a-jellyvision-insists-i-you-don-t-know-jack-i-again). A reviewer's verdict: "Without Cookie, this game would quickly be just another forgettable trivia game" — [via Wikipedia](https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(2011_video_game))
- The TMP host was voiced by Spencer Ham — [Jackbox](https://jackboxgames.com/making-the-jackbox-party-pack-3). In TMP3 the joke turns on the host: his mother's voice intrudes "during moments of failure, like when everybody gets the question right, when nobody dies" — [Gamer Social Club](https://gamersocialclub.ca/2026/09/28/interview-with-jackboxs-trivia-murder-party-iii-team/)
- The players should get the laughs. Creative director Brooke Breit cites the improv idea of "making your scene partner look good" and says "we're just kind of giving you the diving board" — [WFDD](https://www.wfdd.org/2025-10-23/how-chicagos-famous-second-city-comedy-club-fueled-blockbuster-party-game-jackbox)

**A shipped example of state-based lines**
- Fibbage 2's audience mode stores quips in 34 buckets keyed by *number correct so far* and *questions played* (0/1 up to 6/7), mostly 4-7 lines each, picked at random. A perfect 7/7 gets a "bonus fact" instead — [CODE: Fibbage 2](https://jackbox.tv/). Samples, verbatim:
  - 1 of 1: "Nailed it! Now just do that six more times. No pressure!"
  - 1 of 2: "One out of two. Math is hard but that's roughly a success rate of 46%."
  - 0 of 3: "0 for 3. No need to panic. Stay calm until you're 0 for 4."
  - 2 of 5: "Two questions left. Do it for pride."
  - 6 of 6: "Perfect after six! Eternal glory is just one question away!"
  - 0 of 7: "You did it! Zero for seven! Take that, success!"

### Inferences
- Best model for JParty: a table of short lines keyed on game state (streak, lead change, big wager lost, nobody buzzed, first correct answer, last place climbing), drawn without replacement and remembered across games on that host device.
- Spend variants where lines are jokes and heard often (wrong answer, no buzz, Daily Double). Keep functional calls plain.
- For a mixed-age room, aim jokes at the clue, the situation or the host, not the person. The caustic YDKJ tone is that show's artistic choice, not a requirement; [JP] says reacting to inaction doesn't mean the character has to be a jerk (paraphrase).
- Where a human judges or an AI ruling is unsure, keep the reaction neutral.
- [JP]'s advice to track players' gender is dated. Use names and "you".

### Gaps
- Cookie quotes above come from 1990s games. No verified transcripts of modern host lines were collected; wiki quote pages were thin.
- No GDC talk by Jackbox writers was found in the searches run.

## 5. How are prompts, buttons, error text and waiting messages worded?

### Takeaway
Phone copy is very short: a verb or a status, usually 2-6 words. Personality is saved for a few key moments, and waiting text names who or what everyone is waiting for.

### Cited Findings
All strings are verbatim from the public controller code at [jackbox.tv](https://jackbox.tv/) unless noted.

| Moment | Wording | Game |
|---|---|---|
| Start game | "EVERYBODY'S IN" (then "CANCEL") | Fibbage, TMP |
| Start game, newer | "Press to Start" / "Press to Cancel" | shared, newer games |
| Lobby waiting | "Waiting for {name} to start the game" | shared |
| Lobby count | "{count} of {maxPlayers} players joined"; "1 player needed to start" / "{count} players needed to start" | shared |
| Starting | "Game is starting" | shared |
| Your turn | "You're choosing the category!" | Fibbage |
| Not your turn | "{player} is picking a category" | Fibbage |
| Goal | "find the truth!" | Fibbage |
| Submitted | "LIE ENTERED! WAITING FOR OTHER PLAYERS." | Fibbage |
| Phase over | "LYING IS DONE!" | Fibbage |
| Submitted | "Thanks for your answers!" | Quiplash |
| Choice confirmed | "Thank you. Your choice: {choice}"; "You chose: {choice}" | Quiplash 3, Fibbage 3; Fibbage |
| Missed the window | "You didn't make a choice" | Fibbage 2 |
| Progress | "Prompt {current} of {total}"; "Final prompt" | Quiplash 3 |
| Vote | "Which one do you like more?"; "Vote for your favorite" | Quiplash 2; Quiplash 3 |
| Help when stuck | "Lie for me"; "Stuck? Try a safety quip" | Fibbage; Quiplash 3 |
| Commit | "Lock In"; "I give up" | Legends of Trivia |
| Submit nothing selected | "Submit none of them" / "Submit all of them" | TMP2 |
| Empty input | "You can't enter nothing!"; "You need to enter something!"; "You have to draw something!" | Quiplash; Quiplash 3 (older build); shared |
| Rejected text | "That's not allowed, enter something else!"; newer: "I'm afraid you can't write that. Please be respectful of other players." | shared |
| Name tip | "TIP: This game is better when you use your real name!" | Fibbage 3 (Enough About You) |
| Connection | "You have been disconnected."; "RECONNECTED" | shared |
| Load failure | "UNABLE TO LOAD. TAP TO TRY AGAIN." | site loader |
| End | "Play again?"; "Same players" / "New players" / "Change game"; "Thanks for playing!" | shared |

- Fibbage blocks a lie that matches the truth, calling it "too similar to the truth" [WIKI] — [Fibbage](https://jackboxgames.fandom.com/wiki/Fibbage)
- Phones vibrate when a new input screen appears: several controller views call a vibrate helper on attach, default pattern [100, 100] ms — [CODE: Fibbage](https://jackbox.tv/)
- "Limit the number of possible answers"; use narrowly directed prompts even for typed input — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "Many don't even want to take the time to type in their name", so ask only what only the user can answer — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)

### Inferences
- Pattern: name the action in the show's own verb ("LIE ENTERED!", not "Submission received"), then the state ("WAITING FOR OTHER PLAYERS."). Jeopardy equivalents (invented here, not Jackbox copy): "Answer locked in. Waiting on 2 more." / "Sam is picking a clue." / "Time's up."
- The older "EVERYBODY'S IN" answers a question people in the room are actually asking. The newer "Press to Start" is clearer and easier to translate.
- Error text is one plain sentence in the show's voice, saying what to do next.

### Gaps
- TV-side on-screen wording is not in the controller code and was not transcribed.

## 6. How are music, stings, silence and voice used to signal state and urgency?

### Takeaway
Countdown music, spoken question reading and deliberate stillness are documented pacing tools. Published detail on specific cues is sparse; Jackbox audio staff mostly describe identity and staying out of the way.

### Cited Findings
- "We also use 'countdown' music during questions to remind users that time is passing." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- "Prod the user into action with a sound, visual effect or dialogue" when they are slow — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- For long text input: "a little undistracting instrumental music", no interruptions while the user is typing, then a calm nudge such as "Click 'I'm done' whenever you're finished, O.K.?" "Maintaining pacing does not mean maintaining fast pacing." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- The host reading the question and answers directs the eye to the right part of the screen — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Clips recorded months apart must match in mood, pace, volume and pitch, or players notice the seams. A question intro was six clips back to back: "The category is..." / "Astronomy & Laundry Detergent..." / "Two grand for this one..." / "Put your fingers on your buzzers, here's the question..." and so on — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- At Jackbox one Audio Lead usually makes both music and effects for a game — [Jackbox audio](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-audio)
- Brian Chard: audio "should reinforce the vibe of the game" and be "accessible while not taking attention away from the gameplay". Kelly Shuda aimed for "balanced and not too distracting" — [Jackbox audio](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-audio)
- Reuse with variation: FixyText's menu music is its lobby track slowed "wayyyyy down" — [Jackbox audio](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-audio)
- Players could be drowned out by the host: Pack 8 made audio settings reachable mid-game so people could still hear each other "over the dulcet tones of the host's audio" — [Jackbox](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)

### Inferences
- A workable cue set for JParty: one short motif each for buzzers open, buzz accepted, correct, wrong, time out and Daily Double; a low bed under reading; a rising layer in the last few seconds; silence before rulings and Final reveals.
- Duck or stop music under speech, and cut host audio the instant someone buzzes.

### Gaps
- No source gives cue timings, tempo changes, ducking levels or a stated policy on silence.

## 7. What goes wrong with pacing, and what fixes or settings were added?

### Takeaway
Complaints focus on waiting for slow players, idle spectators and filler between actions. Jackbox's answer has been optional settings (extended or no timers, skip tutorials), not slower defaults.

### Cited Findings
**Complaints**
- Job Job (Pack 8): "the pacing is so slow it can suck the mood away and leave people twiddling their thumbs"; quick players "could easily get bored" waiting for slower ones — [Xbox Tavern](https://www.xboxtavern.com/the-jackbox-party-pack-8-review/)
- Pack 9: "there feels like there is a lot of dead time that could be compacted" in Roomerang and Nonsensory; Quixort is dull for the team not playing, with rounds of "a good 5-10 minutes" — [Xbox Tavern](https://www.xboxtavern.com/jackbox-party-pack-9-review/)
- YDKJ 2011: GameSpot said the episode structure can become repetitive, and that the Jack Attack often decided the winner, negating earlier questions — [via Wikipedia](https://en.wikipedia.org/wiki/You_Don%27t_Know_Jack_(2011_video_game))
- Too much talking: YDKJ's non-interactive phone-call segments (up to 90 s) worked while rare (6 in 800 questions). Volume 2 produced more than a dozen celebrity versions; the novelty wore off and feedback was that people "no longer wanted to stare at their screen and listen to these conversations (even with big stars); they wanted to play the game." — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- TMP3 early access: a previewer missed the option to rematch with the same players without re-entering the code — [CGMagazine via Yahoo](https://tech.yahoo.com/gaming/articles/jackbox-games-trivia-murder-party-130000744.html)

**The timer trade-off, in the developer's words**
- "We actually did extend the timers a bit to account for Twitch, but anymore would have been too long when you are forced to wait for someone who is unresponsive." — [Jackbox reply on Steam, Feb 2015](https://steamcommunity.com/app/331670/discussions/0/611698195168609949)

**Fixes and settings**
- Extended timers first appeared in Quiplash [WIKI] — [Jackboxpedia](https://jackbox.wiki/wiki/Quiplash). They were brought back to offset connection lag and give more time in remote play — [Hollywood Reporter](https://www.hollywoodreporter.com/movies/movie-news/jackbox-games-unveils-party-pack-with-enhanced-remote-play-features-4074597/)
- Pack 8 added a No Timers option in some games: "All players must submit answers and votes to move on" — [Jackbox](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/). The Pack 8 reviewer called it "a blessing", because even extended timers were too short for the reviewer's father — [Xbox Tavern](https://www.xboxtavern.com/the-jackbox-party-pack-8-review/)
- Pack 10 toggles: Subtitles, Motion Sensitivity, Extended Timers, No Timers, Skip Tutorials — [Jackbox](https://www.jackboxgames.com/blog/accessibility-features-in-the-jackbox-party-pack-10)
- Settings can be changed mid-game from Pack 8 — [Jackbox](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)
- Many regular players never open the settings — [Jackbox](https://www.jackboxgames.com/blog/responding-to-your-questions-from-the-jackbox-customer-survey). *The Jack Principles* argues against settings: set preferences without asking, and put any that remain on the pause screen — [JP](https://web.archive.org/web/20010706045144/http://www.jellyvision.com:80/deal/JackPrinciplesLong.PDF)
- Method: paper-test first, playtest weekly, watch Twitch streamers for laughter and frustration, and treat feature requests as symptoms: "they usually point to a bigger problem" (Laban) — [Built In](https://www.builtinchicago.org/articles/jackbox-games-design-party-pack)

### Inferences
- Good defaults matter most, since settings go unseen. Offer one "Relaxed timers" switch and one "Skip explanations" switch, both reachable from pause.
- Jeopardy's particular risk is one-at-a-time play: up to 61 clues with most players idle each time. Trimming about 3 s of dead air per clue saves about 3 minutes a game (61 × 3 s = 183 s).
- Keep any passage where nobody can act short and rare.

### Gaps
- The Jackbox support article on accessibility features blocked automated access, so exact extended-timer multipliers are unconfirmed. The only figure found is Dis or Dat, 5 s to 10 s [WIKI].
- Critic evidence comes mainly from one outlet (Xbox Tavern) plus Wikipedia summaries. Treat it as indicative.
