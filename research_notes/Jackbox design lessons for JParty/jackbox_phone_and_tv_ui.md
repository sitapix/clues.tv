# Jackbox phone and TV UI

**How to read the evidence labels**
- **[Official]**: Jackbox blog, support pages or named staff.
- **[Client code]**: read on 2026-12-22 from the JavaScript/CSS that jackbox.tv serves publicly to every player's phone. It proves what the phone client *can* render and its exact wording. It does not prove when the host game sends each screen, and it contains nothing about the TV. The filenames are hashed and will change with new builds.
- **[Reviewer]**: press description or opinion.
- **[Search summary]**: seen only as a search-engine excerpt; the page itself refused to load (403). Lower confidence.
- No game was played or watched for these notes. TV layout claims therefore come from reviewers and official posts, not observation.

## What appears on each screen during join, lobby, instructions, input, waiting, reveal, voting, scoring and game over? What is kept off the phone, and why?

### Takeaway
The TV carries the shared show (host, question, reveal, who fooled whom, scores). The phone carries one private task, then goes to a deliberately dull holding screen. Later games relaxed the original "question is only on the TV" rule: the current Fibbage 4 controller has a place for the question on the phone, while reveals and scores still belong to the TV.

### Cited Findings

**Phase by phase**

| Phase | TV | Phone | Evidence |
|---|---|---|---|
| Join | Room code; QR code from Pack 9 | Code field, name field, one button | [Official: how to join](https://support.jackboxgames.com/hc/en-us/articles/15794759479959-How-do-I-join-a-game) [Search summary]; [Pack 9 post](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/) |
| Lobby | Lobby with room code | Avatar picker. First player gets the start button; others see who they are waiting for | [Client code: join bundle](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js) |
| Instructions | Tutorial plays; skip prompt "usually in the bottom corner" | Only the VIP gets the Skip option | [Customer survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey) |
| Input (Fibbage 2014) | Category names, then the question, read aloud | Category picker for one player; then a text box | [Windows Central review](https://www.windowscentral.com/fibbage-xbox-one-review) |
| Waiting (Fibbage 2014) | The show | Just the Fibbage logo | same review |
| Choosing/voting | Full pool of answers | The same answers as buttons | same review |
| Reveal | Lies one by one with who fell for them, then the truth | Holding screen | same review |
| Scoring | Everyone's scores plus the lies they wrote | Not described as shown on phone | same review |
| Game over | Winner, most-liked liar, credits | "Same players" / "New players" choice | same review |

- Fibbage (2014): "Questions don't appear on your phone; it will simply display the Fibbage logo whenever you're supposed to look back at the big screen." [Reviewer] — [Windows Central](https://www.windowscentral.com/fibbage-xbox-one-review)
- Quiplash: prompts are answered privately on phones; the voting phase shows the question and the two answers on the TV while the host reads them aloud. In the final round all answers appear on a TV grid. — [Windows Central, Quiplash](https://www.windowscentral.com/quiplash-review)
- Quiplash gives each player two prompts on their own phone; everyone gets the same prompt in the final round. — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Secret information is the phone's special job. In Push the Button, aliens and humans privately receive different questions, then all answers go on the shared screen. Engineer Chase McClure: "That's just the kind of game that only works on a phone." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- YDKJ: Full Stream has a dedicated phone screen for being "screwed": "You've been SCREWED!", the screw type, "Good luck!". So the victim learns the detail on their own device. [Client code] — [YDKJ 2018 bundle](https://bundles.jackbox.tv/main/pp5-ydkj2018/yXFuoy11.js)
- YDKJ: Full Stream's fast finale (Jack Attack) has phone button styles for correct (green) and incorrect (magenta), and a 10-second draining fill on the buttons. So right/wrong feedback and time pressure can be on the phone in a speed round. [Client code] — [YDKJ 2018 stylesheet](https://bundles.jackbox.tv/main/pp5-ydkj2018/assets/l6q_L91Z.css)
- Trivia Murder Party 3's phone client has personal-status lines: "you are safe", "you are at risk", "you are a ghost". [Client code] — [TMP3 bundle](https://bundles.jackbox.tv/main/standalone-tmp3/QQhfIqwy.js)
- Fibbage 4's phone client has an instruction line plus a question slot on both the writing and the choosing screens. [Client code] — [Fibbage 4 bundle](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)
- Fibbage 4's phone instructions are two to six words: "PICK A CATEGORY", "ENTER A LIE", "ENTER A LIE FOR EACH", "ENTER A LIE THAT FITS BOTH", "PICK THE TRUTH", "AWARD LIKES". [Client code] — same bundle
- Fakin' It's remote mode shows the reverse problem: gestures normally made in the room had to become controller options "and then those actions are shown on the game screen." Director Tim Sniffen also says they paid "a lot of attention to the timing and order of operations when things are revealed" so it was "easy to process all the information on screen." — [Xbox Wire](https://news.xbox.com/en-us/2024/09/13/how-jackbox-games-took-a-beloved-party-game-and-made-a-new-remote-play-version/)

**Stated reasons for the split**
- Laban: the games "pull you along, and you've got something to do, and we will react to it, but it's not [a stressful experience] where you're juggling a lot of different things at the same time." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Laban on non-gamers: "Oh, I have to do something now because the man on the TV wants me to do something." He calls the format a "weird hybrid of passive and active media." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Bilder: phones are "not just skinning a gamepad"; "You needed to be able to type or draw with your finger." — [Nintendo Life](https://www.nintendolife.com/features/time-to-laughter-is-like-zero-jackbox-games-ceo-on-quiplash-t-shirts-and-10-years-of-party-packs)

### Inferences
- The holding screen is an attention tool. A blank-ish phone gives no reason to keep looking down, so heads come up for the reveal.
- What stays off the phone is anything that would spoil a shared moment: the correct answer, others' answers, and standings before the TV shows them.
- For Jeopardy: put the clue, board, buzz winner, ruling and score change on the TV first. Keep the phone to buzz, wager, answer and personal state. Final Jeopardy wagers and answers are the natural "private phone" content.
- Repeating the clue on the phone *during input only* follows Fibbage 4 and helps players who cannot read the TV. The cost is eyes down before the buzz, so opening it after the clue has been read is a sensible compromise. This is a judgment, not a Jackbox rule.

### Gaps
- No Jackbox statement was found explaining why the question was kept off the phone, or why Fibbage 4 gained a phone question slot.
- No first-hand capture of TV scoring or reveal layouts for Tee K.O., Drawful or Trivia Murder Party.

## How does the join flow work and why was it designed that way?

### Takeaway
Four letters and a name in a browser, with no app, because Jackbox's earlier app made the room groan. The current form does quiet work: it validates the code as soon as the fourth letter lands, names the game it found, and swaps the button label instead of throwing errors.

### Cited Findings

**Why a browser**
- The OUYA version of YDKJ used an app, JackPad, that needed the same network and a pairing step. Bilder: "We quickly learned from that OUYA experience that an app was friction," and he describes "that collective groan in the room." — [Nintendo Life](https://www.nintendolife.com/features/time-to-laughter-is-like-zero-jackbox-games-ceo-on-quiplash-t-shirts-and-10-years-of-party-packs)
- Laban: after moving to the web, "all players had to do was enter a room code." — [Pocket Gamer](https://www.pocketgamer.com/the-jackbox-party-pack-12/interview-with-allard-laban-cco/)
- QR sign-in arrived in Pack 9 (2022); it opens jackbox.tv with the code filled in. — [Jackbox blog](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/). The original 2014 Fibbage also offered a QR code, and Quiplash then dropped it. — [Fibbage review](https://www.windowscentral.com/fibbage-xbox-one-review), [Quiplash review](https://www.windowscentral.com/quiplash-review)

**Form behaviour [Client code] — [join bundle](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js)**
- Code is exactly 4 letters, A–Z only. Typing is upper-cased and other characters are stripped. Placeholder: "ENTER 4-LETTER CODE".
- Room lookup fires automatically at the fourth letter. The status line then shows the game's name, or "Room not found".
- Name limit is 12 characters with a live remaining count, upper-cased. Placeholder: "ENTER YOUR NAME".
- Autocorrect, autocapitalise and autocomplete are off on both fields.
- One button changes meaning with state: Play / RECONNECT / JOIN AUDIENCE / GAME IS FULL / GAME HAS STARTED. It is disabled until the form is valid.
- A full or started room offers the audience instead of a dead end, when the audience is enabled.
- A rejected name gets: "This game has profanity filters enabled. Please pick a different name."

**VIP and starting**
- The VIP is the first person to join. — [Customer survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)
- Older games' VIP wording [Client code]: "Waiting for all players to join", then "Press this button when everybody has joined" with the button "Everybody's In", then "Press this button to cancel game start". Non-VIP default: "Sit back and relax!" — [TMP2 bundle](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js)
- Newer shared wording [Client code]: "{count} of {max} players joined", "{count} players needed to start", "Waiting for {name} to start the game", "Press to Start", "Press to Cancel". — [join bundle](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js)
- "Start Game from Controller" moves starting from the VIP's phone to the host device, for when the host "aren't the first player to join." — [Pack 9 post](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/)

**Avatars, kicking, censoring**
- Fibbage 4 shows avatars as a three-across grid titled "PICK YOUR CREATURE"; taken ones are marked unavailable. [Client code] — [Fibbage 4 bundle](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)
- Older games let the VIP censor a player's content from their phone, with a confirm step: "Censor this?" / "Yes, Censor!" / "No!". [Client code] — [TMP2 bundle](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js)
- Kicking was "one of our most requested features ever" and came only in Pack 9. In the lobby anyone can be kicked, even the VIP, whose role then passes on. Mid-game, kicked players stay visible so progress is preserved. — [Pack 9 post](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/)
- Moderators can screen content before it appears on the TV. — [same post](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/)

**Replay and return**
- End-of-game buttons are "Same players", "New players", and in newer games "Change game". [Client code] — [join bundle](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js)
- Dropped players are told to refresh and tap "Reconnect", and not to change their name. Jackbox says this works "90% of the time." — [Customer survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)

### Inferences
- A named wait ("Waiting for Sam to start") moves the nagging from the software to the room, and tells everyone who holds the button.
- "Everybody's In" asks a social question the software cannot answer. A cancel button makes a wrong press cheap.
- Letters only avoids 0/O and 1/I mix-ups between digits and letters. Jackbox was not found saying this.

### Gaps
- No official explanation found for choosing four letters, or for giving control to the first player.

## How are phone controls designed?

### Takeaway
Three input types only: draw, pick a button, type. Every screen is one instruction and one action, with full-width buttons and errors shown in place. The phone buzzes when it needs you, on devices that support it.

### Cited Findings
- McClure: the user can draw, choose between buttons, or input text. "We try to keep it pretty simple." Having learned a few games, players "have essentially learned how to play all of them" (the writer's paraphrase). — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- The games "never ask players to make multiple choices in a given moment" (paraphrase of Laban). — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- The older games share a small set of phone screens named Lobby, Logo, MakeSingleChoice, EnterSingleText, Draw, Sortable and Shoot. "Logo" is the holding screen. [Client code] — [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js), [Quiplash 2](https://bundles.jackbox.tv/main/pp3-quiplash2/COjDIXz3.js)

**Size [Client code, CSS]**
- TMP2 answer buttons: at least 64px tall, full width. YDKJ 2018 answer buttons: 24px type. — stylesheets for [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/assets/CYiT2Bs2.css), [YDKJ 2018](https://bundles.jackbox.tv/main/pp5-ydkj2018/assets/l6q_L91Z.css)
- Fibbage 4: 22px bold buttons at 85% width with 17px vertical padding; lobby and post-game buttons at least 55px tall. Shared dialogs use 48px buttons. The layout column is 320–450px wide. — [Fibbage 4 stylesheet](https://bundles.jackbox.tv/main/pp9-fourbage/assets/Dw6pGAIW.css)

**Text entry [Client code] — [Fibbage 4](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)**
- Character limit, emoji stripped, autocorrect off, Enter submits. Submit stays disabled while the box is empty.
- Each change to the text is sent as it is typed, not only on submit.
- "LIE FOR ME" sits under the submit button, after "OR", styled as a secondary button. It opens a short "PICK A LIE" list. It is the escape hatch for a blank mind; in 2014 it cost points ([review](https://www.windowscentral.com/fibbage-xbox-one-review)).
- TMP3's text box takes keyboard focus and vibrates when it appears. — [TMP3](https://bundles.jackbox.tv/main/standalone-tmp3/QQhfIqwy.js)

**Confirmation and waiting [Client code]**
- One tap commits an answer; there is no "are you sure?". In Fibbage 4 the tapped button is marked selected, the others are marked unselected, further taps are ignored, and a failed send clears the selection so the player can retry. — [Fibbage 4](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)
- Older games replace the choices with "Thank you. Your choice: …". Timejinx uses "You chose". — [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js), [Timejinx](https://bundles.jackbox.tv/main/pp10-time-trivia/rS8FVYuD.js)
- Confirmation is kept for destructive acts such as censoring. Legends of Trivia uses "Lock In". — [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js), [Legends of Trivia](https://bundles.jackbox.tv/main/pp11-trivia-rpg/Apwt_mhG.js)

**Errors [Client code]**
- Plain and mildly funny: "You can't enter nothing!", "You have to draw something!", "I'm afraid you can't write that. Please be respectful of other players." — [join bundle](https://bundles.jackbox.tv/main/@connect/CZa2Q_w_.js)
- Fibbage 4 shows errors in a speech bubble directly under the box, with separate treatments for profanity and for typing the real answer. The text is kept so it can be edited. — [Fibbage 4](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)
- TMP3 number entry states the limit: "NUMBERS ONLY", "MUST BE AT LEAST {value}". — [TMP3](https://bundles.jackbox.tv/main/standalone-tmp3/QQhfIqwy.js)

**Haptics**
- In older games, drawing and text screens call a double 100ms vibration as they appear. TMP2's rotary phone minigame pulses once per dialled number. [Client code] — [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js)
- The browser vibration feature is not supported in iOS Safari, but is in Chrome for Android. — [caniuse data](https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/vibration.json)

### Inferences
- Sending text as it is typed means a timeout can probably still use a half-finished answer. Whether the host does so was not confirmed.
- Vibration is a bonus, never the only cue, since iPhones ignore it.
- For Jeopardy: a full-screen buzzer; one-tap commit with visible "locked in" state; a wager screen that states the allowed range; errors beside the field; and a "no idea" option so nobody stalls the room.

### Gaps
- No official touch-target standard found. Sizes above are read from CSS and were not measured on a device.

## How is the TV designed for legibility across a room and over a stream?

### Takeaway
Jackbox publishes no type-size or contrast rules that could be found. What is documented is redundancy: a host reads things aloud, subtitles exist, player colours repeat on both screens, and reveals are ordered. For numbers, use platform TV guidelines.

### Cited Findings

**Jackbox**
- From Pack 7, every game reads the room code aloud "so that you don't have to see it." — [Pack 7 accessibility post](https://www.jackboxgames.com/new-accessibility-features-in-the-jackbox-party-pack-7/)
- In Quiplash the host reads questions aloud during voting while they are on screen. — [Windows Central](https://www.windowscentral.com/quiplash-review)
- Player identity: TMP2's phone top bar has a matched text/background colour pair for eight player colours, plus one for the audience. [Client code] — [TMP2 stylesheet](https://bundles.jackbox.tv/main/pp6-triviadeath2/assets/CYiT2Bs2.css)
- The motion-sensitivity setting makes "in-game art and animation … more static." — [Pack 9 post](https://www.jackboxgames.com/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9/)
- Streaming: Jackbox recommends extended timers to offset stream delay, and offers room-code hiding. — [Pack 8 post](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)
- A Pack 3 reviewer praised that vital information goes to the phone, "so you don't have to squint at the big screen too much." — [Gaming Trend](https://gamingtrend.com/party-pentathlon-the-jackbox-party-pack-3-review/)

**TV guidelines for comparison (not Jackbox) — [Microsoft, Designing for Xbox and TV](https://learn.microsoft.com/en-us/windows/apps/design/devices/designing-for-tv)**
- Assume viewing from about 10 feet. Show about as much information as on a phone, not a desktop.
- Main text at least 15 effective pixels, secondary at least 12. At the default 200% scale that is 30px and 24px on a 1920×1080 screen. These are floors.
- Keep essential content out of the outer 5%: 27 effective pixels top and bottom, 48 at the sides (54px and 96px at 1080p).
- TVs render colour differently, so don't rely on subtle colour differences. RGB values of 16–235 are generally safe.
- Amazon also says to keep UI out of the outer 5%. — [Fire TV guidelines](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html) [Search summary]

### Inferences
- Clue text should sit far above the 30px floor, because it is the main content and people sit at the edges of the room.
- Give each player a name, colour and avatar or shape on both screens. Colour alone fails colour-blind players and cheap TVs.
- Reveal in sequence: who answered, what they said, right or wrong, then the score change.

### Gaps
- No sourced data on Jackbox's TV type sizes, contrast or on-screen timer design. Measuring gameplay video would fill this.
- No evidence was found of a colour-blind mode; absence from search results is not proof.

## What have Jackbox designers said about philosophy, testing, accessibility and corrected mistakes? What do players criticise?

### Takeaway
The philosophy is the founder's "Jack Principles": one task at a time, few choices, always clear what to do next, and a host who seems aware of you. Mistakes they fixed were mostly friction and control: the app, unskippable tutorials, no kicking, no undo. Critics dislike fiddly motion controls and overloaded screens.

### Cited Findings

**Philosophy**
- The Jack Principles, as summarised by Built In: limit choices, give one task at a time, make sure users always know what to do next, make them aware the program is waiting, make input efficient; then create and maintain "the illusion of awareness." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Laban: "If I find it difficult, then, you know, my aunt's going to find it very difficult." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Bilder's prototype test: "how fast do you get to laughter?" — [Nintendo Life](https://www.nintendolife.com/features/time-to-laughter-is-like-zero-jackbox-games-ceo-on-quiplash-t-shirts-and-10-years-of-party-packs)
- Laban on YDKJ: "it was up to the player to keep up with us … We're a bit more lenient nowadays." — [Pocket Gamer](https://www.pocketgamer.com/the-jackbox-party-pack-12/interview-with-allard-laban-cco/)

**Testing**
- "We paper-test everything initially." Then staff playtests at different group sizes, outside testers with surveys, and watching Twitch streams for laughter and frustration. — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- They avoid taking prescriptive notes literally: such notes "usually point to a bigger problem." — [Built In](https://builtin.com/articles/jackbox-games-design-party-pack)
- Directors keep asking, "Does this make sense to the player?" (Brooke Breit). — [Pack 10 directing post](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)

**Changes made**
- App replaced by browser (see join section).
- Timejinx: open-ended year guesses "made people anxious," so the team added year ranges as "guardrails" and ensured "nobody could lose on one question alone." — [Pack 10 directing post](https://jackboxgames.com/blog/behind-the-scenes-of-pp10-directing)
- Tutorials became skippable in most games from Pack 6. — [Survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)
- Settings can be opened mid-game from Pack 8. — [Pack 8 post](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)
- Drawing: Jackbox defended having no eraser ("It's called Dr-AWFUL for a reason") in 2022, then added an undo button in Dirty Drawful in 2024. — [Survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey), [Xbox Wire](https://news.xbox.com/en-us/2024/09/13/how-jackbox-games-took-a-beloved-party-game-and-made-a-new-remote-play-version/)
- Tee K.O. 2 added "Draw For Me", which submits a staff-made drawing. — [Pack 10 accessibility post](https://jackboxgames.com/blog/accessibility-features-in-the-jackbox-party-pack-10)

**Accessibility**
- Pack 10 settings: Subtitles, Motion Sensitivity, Extended Timers, No Timers. — [Pack 10 accessibility post](https://jackboxgames.com/blog/accessibility-features-in-the-jackbox-party-pack-10)
- In Job Job's No Timer mode, "All players must submit answers and votes to move on." — [Pack 8 post](https://www.jackboxgames.com/streaming-moderation-accessibility-features-jackbox-party-pack-eight/)
- Jackbox rates games for screen-reader use based on the phone controller; TV content such as lobbies may be less compatible. — [Support article](https://support.jackboxgames.com/hc/en-us/articles/15794836346775-Which-games-or-packs-work-best-with-screen-readers) [Search summary]
- The phone client has a live text log for screen readers, and labels such as "lie for me button" and "avatar - unavailable". [Client code] — [TMP2](https://bundles.jackbox.tv/main/pp6-triviadeath2/BaU_7e-3.js), [Fibbage 4](https://bundles.jackbox.tv/main/pp9-fourbage/DBnJkyRY.js)

**Criticism**
- Zeeple Dome's flick controls: "really unresponsive" ([Push Square](https://pushsquare.com/reviews/ps4/jackbox_party_pack_5)); "fiddly and unresponsive at times" ([TheXboxHub](https://www.thexboxhub.com/the-jackbox-party-pack-5-review/)).
- A Pack 7 reviewer found one game's TV display incomprehensibly dense while the real action was on phones. — [Gamepur](https://www.gamepur.com/reviews/review-the-jackbox-party-pack-7) [Search summary]
- Dodo Re Mi: "turgid tutorial" and frustrating input lag. — [Digitally Downloaded](https://www.digitallydownloaded.net/?p=63354)
- Customers complain of phones disconnecting mid-game and of having to sit through tutorials. — [Survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)
- Jackbox notes many regular players have never opened the settings menu, so requested features go unseen. — [Survey post](https://jackboxgames.com/responding-to-your-questions-from-the-jackbox-customer-survey)

### Inferences
- The best-liked controls are taps and text; the criticised ones ask the phone to be a precise gamepad. A buzzer is timing-sensitive, so it needs instant local feedback and a visible ruling on who was first.
- Put important options (longer timers, skip tutorial) in the lobby, not behind a settings menu.
- Timejinx's guardrails suit wagers: show the allowed range and offer presets.

### Gaps
- The original Jack Principles paper was not read; only Built In's summary.
- No talk or interview by Arnie Niekamp, Steve Heinrich, Evan Jacover or Harry Gottlieb on phone UI was found. No GDC talk was found.
- Reddit AMAs and Fandom wiki pages would not load, so fan criticism is under-represented and no claim here rests on a wiki.
