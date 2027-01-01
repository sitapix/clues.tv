import { SessionState, TriviaClueBonus } from "clues-shared";

import type { getClueView } from "../session/clue-view";

// who's asking. nobody should have to read about buttons that aren't on their screen
export interface HelpAudience {
    isPlayer: boolean;
    // they're in a game, or at least in its lobby
    isJoined: boolean;
    isSolo: boolean;
    hasBigScreen: boolean;
    // they can pause, remove players, and change the settings
    isInCharge: boolean;
}

export const HelpTopicID = {
    Basics: "basics",
    Picking: "picking",
    Buzzing: "buzzing",
    Answering: "answering",
    WildWager: "wild-wager",
    AllPlay: "all-play",
    FinalClue: "final-clue",
    Starting: "starting",
    Joining: "joining",
    Signature: "signature",
    Buzzer: "buzzer",
    WrongCall: "wrong-call",
    Sound: "sound",
    Pausing: "pausing",
    Disconnected: "disconnected",
    Waiting: "waiting",
    Removing: "removing",
    MissingClues: "missing-clues",
    TextSize: "text-size"
} as const;

export type HelpTopicID = (typeof HelpTopicID)[keyof typeof HelpTopicID];

export interface HelpTopic {
    id: HelpTopicID;
    title: string;
    // each of these is its own paragraph
    details: string[];
}

export interface HelpSection {
    title: string;
    topics: HelpTopic[];
}

function getRules({ isSolo, hasBigScreen }: HelpAudience): HelpTopic[] {
    const board = isSolo || !hasBigScreen ? "the board" : "the board on the big screen";

    return [
        {
            id: HelpTopicID.Basics,
            title: "The basics",
            details: [
                `Someone picks a clue from ${board}, and the host reads it out loud. Buzz in if you know the answer, then type it.`,
                "Get it right and you win what the clue is worth. Get it wrong and you lose that much, so your score can go below $0.",
                "A normal game has two rounds and a final clue. The second round, Double Trouble, is worth twice as much. Whoever has the most money at the end wins."
            ]
        },
        {
            id: HelpTopicID.Picking,
            title: "Picking a clue",
            details: [
                "Whoever got the last clue right picks the next one. If nobody did, the same person picks again. A new round starts with whoever has the lowest score.",
                "Clues that are worth more are usually harder."
            ]
        },
        {
            id: HelpTopicID.Buzzing,
            title: "Buzzing in",
            details: [
                'Wait until the host is done reading. Your buzzer turns red, gets a white ring, and says "Buzz". The fastest reaction wins.',
                "Buzzing too soon locks you out for a quarter of a second. If someone else gets it wrong, everyone who hasn't answered yet can buzz again.",
                "On a computer, you can also buzz with the space bar."
            ]
        },
        {
            id: HelpTopicID.Answering,
            title: "Typing your answer",
            details: [
                'Type it and tap "Lock it in" before time runs out. You don\'t need to say "What is", and small typos are fine. A last name is usually enough.',
                "If you're close, you might be asked to be more specific and get one more try.",
                '"I don\'t know" and running out of time both count as a wrong answer.'
            ]
        },
        {
            id: HelpTopicID.WildWager,
            title: "Wild Wagers",
            details: [
                "These are hidden on the board. Whoever picks one is the only one who gets to answer it, and they decide how much it's worth before they see the clue.",
                "You can wager everything you have. If that isn't much, you can still wager as much as the most expensive clue of the round."
            ]
        },
        {
            id: HelpTopicID.AllPlay,
            title: "All Plays",
            details: [
                "Everyone answers at the same time, without buzzing. Wrong guesses are free, so guess even if you're not sure.",
                "These are in Party games, and in custom games that add them."
            ]
        },
        {
            id: HelpTopicID.FinalClue,
            title: "The Final Clue",
            details: [
                "You only see the category at first. Wager as much of your money as you like, and then everyone answers at the same time.",
                "You need more than $0 to wager. If you don't have it, you can still answer for fun."
            ]
        }
    ];
}

function getProblems({ isPlayer, isJoined, isSolo, hasBigScreen, isInCharge }: HelpAudience): HelpTopic[] {
    const topics: (HelpTopic | false)[] = [
        !isJoined &&
            !isSolo && {
                id: HelpTopicID.Starting,
                title: "How do we start a game?",
                details: [
                    isPlayer
                        ? 'With a TV or a computer: open this site on it and choose "Host a game". Then everyone enters its code on their phone.'
                        : 'On a TV or a computer: choose "Host a game". The board goes on that screen, and everyone joins on their phone.',
                    'A tablet can be the big screen too. Open this site on it and choose "Use this as the big screen".',
                    'If you only have phones, choose "Start a game with friends" on one of them, and share the code.',
                    "You can also play solo, with or without bots."
                ]
            },
        !isSolo && {
            id: HelpTopicID.Joining,
            title: "Someone can't join",
            details: [
                !isJoined || hasBigScreen
                    ? "The game code is four letters. It's on the host's screen in the lobby, and in the menu once the game has started."
                    : "The game code is four letters. It's in the lobby, and in the menu under Settings.",
                "Two people can't use the same name. Anyone can still join after the game has started, but they'll start with $0.",
                "If the page won't open and someone is running this game on their own computer, your phone has to be on the same wifi."
            ]
        },
        isPlayer && {
            id: HelpTopicID.Signature,
            title: "How do I draw my signature?",
            details: [
                'Go to Settings in this menu and tap the button that says "signature". You can do this at any time, even in the middle of a game.',
                "It takes the place of the first letter of your name. This device remembers it for your next game."
            ]
        },
        isPlayer &&
            isJoined && {
                id: HelpTopicID.Buzzer,
                title: "My buzzer isn't doing anything",
                details: [
                    '"Wait…" means the host is still reading, or someone else is answering. "Too soon!" means you tapped before it was live.',
                    "You only get one answer for each clue. There's no buzzer during Wild Wagers, All Plays and the Final Clue."
                ]
            },
        isJoined && {
            id: HelpTopicID.WrongCall,
            title: "An answer was judged wrong",
            details: [
                ...(isPlayer
                    ? [
                          isSolo
                              ? 'Tap "I was right" under the result and it gets overturned.'
                              : 'Tap the button under the result, like "I was right" or "That\'s not right". If more than half of the players agree, it gets overturned. Bots don\'t vote.',
                          "In an All Play, one vote counts for everyone who gave the same answer.",
                          "Do it before the next clue is picked. Once someone votes, everyone else gets asked too, and the next clue waits for up to 10 seconds. If you don't see it, look behind \"Last answer\". Final Clue answers can't be voted on."
                      ]
                    : [
                          'Players can tap the button under the result on their phones, like "I was right". If more than half of them agree, it gets overturned. Bots don\'t vote.'
                      ]),
                ...(hasBigScreen && !isSolo
                    ? [
                          isInCharge
                              ? 'You can also fix it yourself. Go to Players in this menu and choose "Fix score" to overturn a ruling, or to give or take away money.'
                              : 'Whoever\'s at the big screen can also fix it. In the menu, go to Players and choose "Fix score".'
                      ]
                    : [])
            ]
        },
        isJoined && {
            id: HelpTopicID.Sound,
            title: "There's no sound",
            details: getSoundDetails()
        },
        isJoined && {
            id: HelpTopicID.Pausing,
            title: "We need a break",
            details: [
                isInCharge
                    ? isPlayer
                        ? "Tap the pause button at the top of your screen. The clock stops until you resume."
                        : 'Choose "Pause game" in this menu. The clock stops until you resume.'
                    : hasBigScreen
                      ? "Whoever's at the big screen can pause the game from the menu."
                      : "Ask the host. There's a pause button at the top of their screen."
            ]
        },
        isJoined && {
            id: HelpTopicID.Disconnected,
            title: isSolo ? "I lost my connection" : "Someone got disconnected",
            details: [
                "Open this site again on the same device, in the same browser. You'll be back in the game with the same score.",
                "If it says the game is open in another tab, tap the button to use the one you're looking at.",
                ...(isSolo
                    ? []
                    : [
                          hasBigScreen
                              ? "If the big screen disconnects, the game pauses until it's back."
                              : "If the host disconnects, the game pauses for a few seconds. Then someone else becomes the host."
                      ])
            ]
        },
        isJoined &&
            !isSolo && {
                id: HelpTopicID.Waiting,
                title: "Someone's taking forever to pick",
                details: ["Their phone gets a reminder. If they still don't pick, it's someone else's turn."]
            },
        isJoined &&
            !isSolo &&
            isInCharge && {
                id: HelpTopicID.Removing,
                title: "I need to kick someone",
                details: [
                    hasBigScreen
                        ? "Go to Players in this menu. They won't be able to rejoin this game, but their score stays up."
                        : "Tap the X next to their name in the lobby. They won't be able to rejoin this game. You can't kick anyone once it has started."
                ]
            },
        (isInCharge || isSolo) && {
            id: HelpTopicID.MissingClues,
            title: "It couldn't find enough clues",
            details: ["Try a wider range of years. If that doesn't help, wait a moment and try again."]
        },
        {
            id: HelpTopicID.TextSize,
            title: "The text is too small",
            details: [isPlayer ? 'Go to Settings in this menu and turn up "UI scale".' : 'Go to Display in this menu and turn up "Text and menus".']
        }
    ];

    function getSoundDetails() {
        // only one screen makes any noise
        if (isInCharge || isSolo) {
            return [
                `${isPlayer ? "Tap" : "Click"} anywhere on this screen. Browsers don't play any sound until you do.`,
                `If that doesn't help, go to Sound in this menu and make sure it isn't turned down. Then check the volume of your ${isPlayer ? "device" : "TV or computer"}.`
            ];
        }

        return [
            isPlayer && !hasBigScreen
                ? "It only comes from the host's phone. Ask them to turn it up."
                : isPlayer
                  ? "It only comes from the big screen, not from your phone. If that's silent, click anywhere on it and check its volume."
                  : "Click anywhere on this screen, and then check your volume."
        ];
    }

    return topics.filter(topic => topic !== false);
}

export function getHelpSections(audience: HelpAudience): HelpSection[] {
    return [
        { title: "How to play", topics: getRules(audience) },
        { title: "Stuck on something?", topics: getProblems(audience) }
    ];
}

type HelpClueView = Pick<ReturnType<typeof getClueView>, "triviaClue" | "isPlaying" | "isShowingPick">;

// whatever is going on right now is probably why they're asking
export function getCurrentHelpTopicID(sessionState: SessionState, { triviaClue, isPlaying, isShowingPick }: HelpClueView): HelpTopicID {
    if (triviaClue && (isPlaying || isShowingPick)) {
        switch (triviaClue.bonus) {
            case TriviaClueBonus.Wager:
                return HelpTopicID.WildWager;
            case TriviaClueBonus.AllPlay:
                return HelpTopicID.AllPlay;
            case TriviaClueBonus.AllWager:
                return HelpTopicID.FinalClue;
        }

        switch (sessionState) {
            case SessionState.ClueResponse:
                return HelpTopicID.Answering;
            case SessionState.WaitingForClueDecision:
            case SessionState.ReadingClueDecision:
                return HelpTopicID.WrongCall;
            default:
                return HelpTopicID.Buzzing;
        }
    }

    return sessionState === SessionState.PromptClueSelection ? HelpTopicID.Picking : HelpTopicID.Basics;
}
