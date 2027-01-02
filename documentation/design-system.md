# Design system

How Clues! looks on a phone and in every menu, and the reason behind each size. All of these are in [tokens.css](../client/src/style/tokens.css). Use them by name, and never type in a size of your own.

The sizes in here are what everything was designed at, when 1em is 16px. It's easier to read a little larger than that, so at the usual setting everything that's made of text, including the spaces, buttons and corners, is 15% larger on screen. That's what 100% means under "Text and menus" (see [ui-scale.ts](../client/src/misc/ui-scale.ts)).

## What makes it Clues!

- **One big thing at a time.** Each screen has one thing to read or one thing to do, and it's the largest thing there
- **Everything has a place.** You're at the top, the clue is under that, then the scores, and then the box. None of them move from one step of the game to the next
- **The bottom is for your thumb.** Anything you do during a game happens in the bottom third of the screen. A wager needs more room than that, because it's the only thing that takes some thought
- **Round holds round.** The box at the bottom is very round, so everything inside it follows its curve
- **Color means something.** If it doesn't mean anything, it's blue
- **People are their signatures.** They're faster to recognize than names are to read
- **It talks like a person.** "I was right", instead of "Appeal decision"

## Space

There are six spaces. Pick one by what the two things are to each other, and not by how it looks. Things that are closer together look like they belong together, so the space is what explains the screen.

| Name | Size | Use it between | For example |
|---|---|---|---|
| `--space-inside` | 4px | The parts of one thing | A name and its score |
| `--space-together` | 8px | Things that belong together | A label and its text box, or two buttons in a row |
| `--space-between` | 12px | One thing and the next | The clue and the scores, or what the box says and its button |
| `--space-edge` | 16px | The edge of something and what's in it | The sides of the clue, or of the screen |
| `--space-apart` | 20px | One group and the next | Two settings |
| `--space-corner` | 12px | The edge of something round and what follows its corner | The box and its button |

A space is the same size no matter how large the text next to it is. When there isn't enough room, they all get smaller except for `--space-corner`, because corners don't shrink either (see [Corners](#corners)).

## Buttons

Buttons and text boxes are 48px tall (`--control-height`), so any two of them line up. It's easy to hit without looking, and it's never less than 44px, no matter how small the phone is. The top row is 44px (`--header-height`), because the clue needs everything that's left.

The home page has more room. The buttons and text boxes are never less than 52px (`--home-control-height`) on a computer or a tall enough phone or tablet, even with smaller text. The button labels start at 18px (`--text-action`). Shorter phones keep the usual sizes so every way to play fits. On a computer the logo gives up space first.

On a TV the two cards take up a little more than 90% of the width at the usual setting. At 1080p that gives the home page 33px text and 100px buttons. The slider goes up to 130%, in smaller steps than everywhere else so both cards stay side by side. The board keeps its own scale.

What a button looks like says how much it matters:

| Looks | Means | How many |
|---|---|---|
| Filled in with gold | This is what most people want to do next | One per screen at most |
| Only an outline | You can, but you don't have to | As many as it needs, but fewer is better |
| Filled in with red | You're about to leave or lose something | One, as far from everything else as it can be |
| Faded, with no fill | You can't yet | |

**Width.** A button fills its row. Two buttons in a row are the same width. The only button that's as wide as its own words is one that shares its row with something else, like "Lock it in" next to the text box. That one says "I don't know" while the box is empty, and it's always wide enough for both, so nothing moves while someone's typing.

**Place.** A button is always under the words that it's about. If there's a gold one and an outlined one, gold is on top.

**Asking first.** Only when it can't be undone, like kicking a friend from the game. The question is the title, and the gold button is the one that changes nothing. Anything you could just do again, like kicking a bot, happens right away.

## The box

The box at the bottom is the buzzer, or whatever there is to say instead. It's the same size and in the same place either way, about a third of the screen (`--box-height`).

- **The words** are in the middle of whatever room there is: who it's about, then the one big thing, then a detail if it needs one
- **The lights** are in a notch at the top of the buzzer. They're pure white without a glow, and the ones that are off are still visible, so it's clear how many there are to go. They're dark while the host is reading. Then they come on from both sides, and the last one is in the middle, right when the buzzer turns red. There's always 0.3 seconds between them, so that everyone can learn the rhythm. They're on the phone and not on the TV, because that's what everyone is looking at when it's time to buzz
- **The button** is always along the bottom, with 12px (`--space-corner`) below it and on both sides. It never moves, no matter what the words are, and it never gets any closer to the edge
- **The skip button** is always in the bottom right corner. Its spot stays free even when there's nothing to skip, so the button next to it doesn't move either
- **There's only ever one button** besides skip, except for when the game is over. Then there's a way to play again and a way out, next to each other. Leaving is always last, just like on the TV, and it's only an outline, because there's nothing left to lose
- **Two buttons in a row** in here have as much space between them as there is around them (`--space-corner`), so it's hard to hit the wrong one
- **Nothing covers it.** A message that shows up by itself, like "You're the host now", goes at the top of the screen, because the box might be the buzzer
- **Your turn follows you.** The player menu always has a gold Back to game button during a game. When it's your turn, the prompt appears just above it. Settings also has a red outlined Leave game button that opens a separate confirmation
- **Never a list.** Its size would depend on how many people are playing, and it would push the clue off the screen. Say how it went in a few words, like "7 of 12 got it", and put the rest behind the button

## Wagers

It's the one decision in the game that's about everyone else, so the scores are right above it, and there's nothing to open or close.

- **Sliding and typing are the same thing.** Both of them change the one big number, and both of them are always there. A slider is fast and only stops at round amounts, and a number pad is for anyone who wants exactly $4,201
- **It's our own number pad.** The phone's keyboard would cover up the scores, and it closes as soon as someone touches the slider. A laptop has real keys, so it doesn't get one
- **The cursor does what any other cursor would.** A tap moves it, two taps select everything, and it's right up against the digit that it's about
- **What they'd have is what matters,** and not how much they'd win or lose. It's green and red, and it always says "if right" and "if wrong" too
- **It never gives advice.** It doesn't say who they'd pass, because that isn't how everyone wants to play
- **The gold button** is an arrow next to the number, so it's far away from every key. It's 16px from the edge, because 40px minus half of a button is 16px, and that's how it follows the corner. It doesn't do anything for a moment after the last key or the end of a slide, so a finger that slips can't lock it in
- **The scores** are in order here, and they include whoever's holding the phone. When there isn't room for all of them, the closest ones stay
- **Locking it in** is the one time that this screen gets to show off. The gold comes from the button that they just pressed, and the number lands in the middle of all the space that's left. The game doesn't wait for any of it

## Corners

| Name | Size | Use it for |
|---|---|---|
| `--radius` | 12px | Anything that's on the page by itself: buttons, text boxes, cards and tiles |
| `--radius-box` | 40px | The box at the bottom |
| `--radius-inside` | 8px, or a little more when there's less space around it | Anything that's inside of a card or a button, like a signature |
| `--radius-panel` | 48px at 1080p | Any box on the TV that isn't part of the board |

Two corners only look right inside of each other if the inner one is rounder by exactly how far in it is. That's why the buttons in the box look like pills: 40px, minus the outline, minus the space around them, is 24px, and that's half of a button. It's also why that space can't shrink. If it did, the button would almost touch the box at its corners, and nowhere else. A box on the TV works the same way. Whatever's in it is `--panel-space` away from the edge, so its corner goes around the corner of a button.

## Outlines

| Name | Size | Means |
|---|---|---|
| `--outline-tap` | 2px | You can tap this, or type in it |
| `--outline-picked` | 3px | This is the one you picked, or it's someone's turn |
| `--outline-box` | 4px | The buzzers are open or about to be, or this is how it went |

A line between two rows is 1px. So is the one with "or" in it, which goes between choices that lead to completely different places, like joining a game, starting one or playing alone.

## Text

| Name | Size | Use it for |
|---|---|---|
| `--text-small` | 14px, and never less than 12px | Something that's fine to miss |
| 1em | 16px | Everything else |
| `--text-large` | 19px | A detail in the box, or a name |
| `--text-title` | 24px | The title of a menu, or the correct answer |
| `--text-message` | 28px | What the box says |
| `--text-huge` | 48px | The buzzer, the money or the name of the game. There's only ever one of these on screen |

The clue doesn't have a size. It's as large as it can be, and everything else on screen gives up its space for it. That's why a long answer is one size smaller than a short one.

Lines are close together (`--line-tight`), except for the clue (`--line-clue`) and whole paragraphs (`--line-reading`). Titles are extra bold, anything that matters is bold, and the rest isn't.

## Signatures

They're always three wide and two tall, like the space they're drawn in.

| Name | Use it |
|---|---|
| `--signature-small` | In a row, or on a button |
| `--signature-medium` | Next to someone's name in the box |
| `--signature-large` | By itself in the box |

## Color

| Color | Means |
|---|---|
| Bright blue | The game: the clue and the board |
| Gold | Yours to do, or what to look at first |
| Red | The buzzers are open, or you're about to leave |
| Green | You were right |
| Pink | Somebody was wrong. It's only ever an outline and the amount, on the phones and on the TV, because red is the buzzer |
| Light red | What they'd have left if they lose a wager (`--phone-at-risk`). It hasn't happened yet, and there's no buzzer on that screen |
| Dark blue | Everything else. It changes with the background they picked |

Color is never the only way to tell. There's always a word, an icon or an outline as well.

- **Every color has a name** in [tokens.css](../client/src/style/tokens.css), so that it can change along with the background. Black and white are the only ones that don't need one
- **Text is easy to read.** It has at least 4.5 times the contrast of what's behind it, or 3 times if it's large. So does the outline of a text box, because that's the only thing that says you can type there. A clue that's stepping back still has to pass
- **The page is the right color before anything else is.** [index.html](../client/index.html) has a copy of the backgrounds, so that nothing flashes
- **Some people pick their own colors.** Windows has a high contrast mode, which replaces all of ours and gets rid of shadows. [high-contrast.css](../client/src/style/high-contrast.css) makes sure that what's picked, and whose turn it is, still stand out

## Layers

Almost nothing should ever be in front of anything else. When it has to be, this is the order, starting from the back:

| Name | What's there |
|---|---|
| `--layer-cover` | A paused game on a phone |
| `--layer-bottom` | The top row on a phone, and the game on the TV |
| `--layer-middle` | Anything that's always within reach, like the menu button |
| `--layer-top` | Something that has to be seen right now, like the timer |
| `--layer-menu` | Any menu, and the question before leaving a game |
| `--layer-debug` | Tools for working on the game |
| `--layer-message` | Something went wrong, or the server has something to say |

The parts of one thing can still go in front of each other, with a 1 or a 2.

- **A notice never covers a button.** When the connection's lost, a phone says so where the score usually is, and a message goes right under the top row
- **There's always a way out of a menu.** The button that closes it, the back button, escape and a tap outside of it all work

## Movement

Something only moves because of what just happened, and it shows where things come from. There are four speeds. Pick one by what it's doing, and not by how it feels.

| Name | Time | Use it when | For example |
|---|---|---|---|
| `--time-press` | 0.12s | It's under someone's finger | A button gives way as soon as it's touched |
| `--time-show` | 0.2s | Something shows up, or it's gone | A menu, or what the box says |
| `--time-pop` | 0.4s | Somebody won or lost something | The money, or the correct answer |
| `--time-travel` | 0.5s | Something goes from one place to another | A clue comes out of its spot on the board |

| Name | Use it for |
|---|---|
| `--ease-out` | Almost everything. It starts right away, and then it settles |
| `--ease-travel` | Anything that travels. It picks up speed first |
| `--ease-pop` | Good news. It goes a little too far, which anywhere else would look like it's celebrating |

- **Things come from somewhere.** A clue grows out of the amount that someone picked, on the TV and on every phone
- **Nobody waits for it.** Every button works while things are still moving. Closing a menu closes it right away, and the game is what fades back in
- **What you just touched stays put.** The button that closes a menu is exactly where the one that opened it was
- **Leaving is a fade.** Nobody needs to see where something went once they're done with it
- Devices that ask for less movement don't get any of it

## When it doesn't fit

Nobody should have to scroll in the middle of a game, so [FitScreen](../client/src/components/common/FitScreen.tsx) makes room in this order:

1. The spaces get smaller, down to half. The one around the button in the box doesn't
2. Then the text does, down to 75%. That's 12px, and nobody should have to read anything smaller
3. Then it scrolls. Whatever there is to do next stays at the bottom of the screen (`.stays-on-screen`), and everything else fades out right before it gets there. Nothing should ever show up behind a round corner

A phone that's held sideways has two columns instead of one that scrolls.

On a tablet or computer, the player’s text grows with the space available. The clue can use a wider column. On wide screens, the lobby and solo setup put the players and game settings side by side.

The size control has a button on either side of the slider. A tap changes the size by five percentage points. A drag only changes the layout when you let go.

The top row is the only thing that doesn't grow with the rest of the text. It stops once it's as wide as the phone (`--text-top-row`), because everything in it has to fit next to each other.

## Scrolling

- **The page never scrolls.** Only what's in it does, and never sideways
- **There's room for the keyboard before it opens.** A wager has its own number pad, but the answer screen starts out as tall as it's going to be with a keyboard, so nothing jumps while it slides in. It only gets taller if there turns out to be no keyboard
- **The background doesn't care about any of that.** It keeps going behind the keyboard and the browser's bar, no matter how tall the screen is
- **Every screen starts at the top.** They all scroll in the same place, so it goes back up whenever there's a new screen or a new clue
- **It stops where it ends.** Scrolling to the end of a list doesn't move whatever's behind it (`overscroll-behavior`)
- **Scrollbars match.** They're dark on a dark background and light on a light one (`color-scheme`)

## When a size isn't in here

First, look for the one that means what you're trying to say. If there really isn't one, write down why, right above it:

```css
/* one-off: another phone has to be able to read it */
height: 11em;
```

`tests/design-system.test.ts` fails if there's a size or a color without a name or a reason, or a name that nothing uses. If the same reason shows up twice, it should probably have a name.

## The TV

There are two kinds of things on the TV:

- **The board**, which is anything that a real one would have: the amounts, the clue, the categories and the podiums. It's square, and it copies the proportions of a real one instead of following any of this
- **Everything else**, which is in front of the board. It's round (`--radius-panel`), and it has a hard shadow (`--shadow-panel`), just like the buzzer has an edge. The lobby, the menu, whoever is answering and the timer are all like this

"Buzz in!" looks exactly like the buzzer on everyone's phone, and it shows up at the same moment. The clue steps back while an answer is being checked, and once the correct one is up.

Everything is sized for a couch. Anything that's meant for the people on it is at least 24px at 1080p. Settings can be smaller, because whoever's changing them is right next to the screen.
