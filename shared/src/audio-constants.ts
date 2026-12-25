import { SessionAnnouncement } from "./session-constants";
import { TriviaClueDecision } from "./trivia-game-constants";

// this estimate is quite generous. the client will always tell the server to cancel the timeout early once its utterance is complete anyway
// that is to say, as long as we don't underestimate the voice duration, the timing will always be as smooth as it can possibly be
// the base duration covers TTS stream startup latency, which happens after the server's timer has already started
export const ESTIMATE_VOICE_DURATION_BASE_MS = 2500;
export const ESTIMATE_VOICE_DURATION_MS_PER_CHARACTER = 120;

export function getVoiceDurationMs(text: string) {
    return ESTIMATE_VOICE_DURATION_BASE_MS + text.length * ESTIMATE_VOICE_DURATION_MS_PER_CHARACTER;
}

export const MIN_VOICE_SPEED = 0.5;
export const MAX_VOICE_SPEED = 2;
export const DEFAULT_VOICE_SPEED = 1;

export function clampVoiceSpeed(voiceSpeed: unknown) {
    if (typeof voiceSpeed !== "number" || !Number.isFinite(voiceSpeed)) {
        return DEFAULT_VOICE_SPEED;
    }

    return Math.min(Math.max(voiceSpeed, MIN_VOICE_SPEED), MAX_VOICE_SPEED);
}

export const VolumeType = {
    Master: "master_volume",
    Music: "music_volume",
    Voice: "voice_volume",
    SoundEffects: "sound_effects_volume"
} as const;

export type VolumeType = (typeof VolumeType)[keyof typeof VolumeType];

export const AudioType = {
    LobbyMusic: 0,
    GameMusic: 1,
    GameMusic2: 2,
    GameMusic3: 3,
    ThinkingMusic: 4,
    BuzzWindowTimeout: 5,
    Applause: 6,
    LongApplause: 7,
    Buzz: 8,
    ClueResponseSubmitted: 9,
    WagerResponseSubmitted: 10,
    CorrectDecision: 11,
    IncorrectDecision: 12,
    ClueSelected: 13,
    FoundWagerBonus: 14,
    AllWagerCategoryRevealed: 15,
    // the server never asks for these. whichever screen makes the noise already knows when it's time
    BuzzersOpen: 16,
    CountdownTick: 17,
    BoardFill: 18
} as const;

export type AudioType = (typeof AudioType)[keyof typeof AudioType];

export const VoiceType = {
    ModernMasculine: "modern_masculine",
    ModernFeminine: "modern_feminine",
    ClassicMasculine: "classic_masculine",
    ClassicFeminine: "classic_feminine",
    LocalFeminine: "local_feminine"
} as const;

export type VoiceType = (typeof VoiceType)[keyof typeof VoiceType];

export const VoiceLineType = {
    ReadCategoryName: 0,
    Announcement: 1,
    PromptClueSelection: 2,
    ReadClueSelection: 3,
    ReadClue: 4,
    RevealClueDecision: 5,
    ShowCorrectAnswer: 6,
    RevealAllWagerCategory: 7,
    IntroduceAllWagerClue: 8,
    RevealFinalWager: 9,
    ShowCorrectAnswerAfterMiss: 10,
    NobodyBuzzed: 11,
    CheckingResponse: 12,
    ClueSelectionNudge: 13,
    RulingReversed: 14,
    PlayedAlongCorrectly: 15
} as const;

export type VoiceLineType = (typeof VoiceLineType)[keyof typeof VoiceLineType];

// "voice line variables" are used to inject live game data into voice lines without needing to construct voice line strings during runtime
// voice line randomization and variable data injection happens on the server in voice-lines::chooseVoiceLine
export const VoiceLineVariable = {
    RoundNumber: "{roundNumber}",
    ReadingCategoryName: "{readingCategoryName}",
    QuotedCategoryText: "{quotedCategoryText}",
    CategoryName: "{categoryName}",
    ClueValue: "{clueValue}",
    ClueAnswer: "{clueAnswer}",
    ClueSelectorName: "{clueSelectorName}",
    SpotlightResponderName: "{spotlightResponderName}",
    LeaderName: "{leaderName}",
    LeaderScore: "{leaderScore}",
    ReactionName: "{reactionName}",
    ReactionAmount: "{reactionAmount}"
} as const;

export type VoiceLineVariable = (typeof VoiceLineVariable)[keyof typeof VoiceLineVariable];

// things that are worth pointing out in between clues, from most to least interesting
export const HostReaction = {
    BigWagerMiss: 0,
    LeadChange: 1,
    BackInTheBlack: 2,
    LongStreak: 3,
    Streak: 4
} as const;

export type HostReaction = (typeof HostReaction)[keyof typeof HostReaction];

export const WELCOME_VOICE_LINES = [
    "Welcome to Clues! Let's begin.",
    "It's time to play Clues! Let's get started.",
    "Welcome to Clues! Let's get right into it.",
    "Welcome to Clues! Let's get started.",
    "This is Clues! Let's get started."
];

export const READ_FIRST_CATEGORY_NAME_VOICE_LINES = [
    `The categories are: "${VoiceLineVariable.ReadingCategoryName}",`,
    `Our first category will be: "${VoiceLineVariable.ReadingCategoryName}",`,
    `In this round, we'll have: "${VoiceLineVariable.ReadingCategoryName}",`
];

// having three duplicates of the same line is my hacky way to implement voice line probability lol
export const READ_MIDDLE_CATEGORY_NAME_VOICE_LINES = [
    `"${VoiceLineVariable.ReadingCategoryName}",`,
    `"${VoiceLineVariable.ReadingCategoryName}",`,
    `"${VoiceLineVariable.ReadingCategoryName}",`,
    `next it'll be: "${VoiceLineVariable.ReadingCategoryName}",`,
    `then: "${VoiceLineVariable.ReadingCategoryName}",`
];

export const READ_LAST_CATEGORY_NAME_VOICE_LINES = [
    `and finally: "${VoiceLineVariable.ReadingCategoryName}".`,
    `and lastly: "${VoiceLineVariable.ReadingCategoryName}".`,
    `and the last will be: "${VoiceLineVariable.ReadingCategoryName}".`
];

export const QUOTED_WORD_CATEGORY_VOICE_LINES = [
    `All of the answers in that category will contain the word "${VoiceLineVariable.QuotedCategoryText}".`,
    `Each answer in that category will contain the word "${VoiceLineVariable.QuotedCategoryText}".`,
    `Every answer there will have the word "${VoiceLineVariable.QuotedCategoryText}" in it.`
];

export const QUOTED_LETTER_CATEGORY_VOICE_LINES = [
    `All of the answers in that category will start with the letter "${VoiceLineVariable.QuotedCategoryText}".`,
    `Each answer in that category will start with the letter "${VoiceLineVariable.QuotedCategoryText}".`,
    `Every answer there will begin with the letter "${VoiceLineVariable.QuotedCategoryText}".`
];

export const QUOTED_OTHER_CATEGORY_VOICE_LINES = [
    `Note that "${VoiceLineVariable.QuotedCategoryText}" is in quotations.`,
    `Keep in mind that "${VoiceLineVariable.QuotedCategoryText}" is in quotations.`,
    `"${VoiceLineVariable.QuotedCategoryText}" is in quotations there.`
];

export const QUOTED_MULTIPLE_CATEGORY_VOICE_LINES = [
    `Notice the "${VoiceLineVariable.QuotedCategoryText}" in quotations.`,
    `Note that the "${VoiceLineVariable.QuotedCategoryText}" are each in quotations.`,
    `Keep in mind that the "${VoiceLineVariable.QuotedCategoryText}" are in quotations there.`
];

export const SESSION_ANNOUNCEMENT_VOICE_LINES: Record<SessionAnnouncement, string[]> = {
    [SessionAnnouncement.StartGame]: [
        // WELCOME_VOICE_LINES is responsible for this
    ],
    [SessionAnnouncement.ClueBonusWager]: [
        // FIRST/SECOND/LAST_WAGER_BONUS_VOICE_LINES are responsible for this
    ],
    [SessionAnnouncement.ClueBonusAllWager]: [
        "It's time for the final clue! Get ready to wager. The category will be...",
        "It's the final clue! Time to make a wager. The category is going to be...",
        "The final clue. Just one more, and your wager decides it. The category is..."
    ],
    [SessionAnnouncement.ClueBonusAllPlay]: [
        `All play! No buzzing, everyone answers this one. The category is: "${VoiceLineVariable.CategoryName}"`,
        `You found an all play for: "${VoiceLineVariable.CategoryName}"! No need to buzz, everyone gets to answer.`,
        `That's an all play! Leave your buzzers alone, everyone gets to answer. The category is: "${VoiceLineVariable.CategoryName}".`
    ],
    [SessionAnnouncement.FinalClue]: [
        "This is the final clue in the round.",
        "This round is almost over! One more clue to go.",
        "Here comes the final clue in the round.",
        "One clue to go."
    ],
    // these don't make any claims about who's winning or what the clues are worth. see the more specific lines below
    [SessionAnnouncement.StartRound]: [
        `On to round ${VoiceLineVariable.RoundNumber}! There's still plenty of money on the board.`,
        `Well played everyone. Here comes round ${VoiceLineVariable.RoundNumber}!`
    ],
    [SessionAnnouncement.StartFinalRound]: [
        // normally SessionAnnouncement.ClueBonusAllWager is responsible for this. this is for final rounds that have an entire board to play
        "This is the last round, and it's still anybody's game!",
        "Here comes the final round! Make it count."
    ],
    [SessionAnnouncement.GameOver]: [
        `Congratulations ${VoiceLineVariable.LeaderName}! You're a Clues champion. Thanks for playing!`,
        `Well played ${VoiceLineVariable.LeaderName}! You won! Thanks for playing!`,
        `${VoiceLineVariable.LeaderName} won the game! Great work! Thanks for playing!`,
        `Your Clues champion is ${VoiceLineVariable.LeaderName}. You rock! Thanks for playing!`
    ]
};

// the second round, as long as its clues are really worth twice as much
export const START_DOUBLE_ROUND_VOICE_LINES = [
    "It's time for Double Trouble! All the clues are worth twice as much here.",
    "We're headed to Double Trouble! Clue values are doubled, so there's plenty of money on the board."
];

export const START_DOUBLE_ROUND_LEADER_VOICE_LINES = [
    `${VoiceLineVariable.LeaderName} is in the lead with ${VoiceLineVariable.LeaderScore}. Clue values will be doubled in the next round.`,
    `${VoiceLineVariable.LeaderName} has the lead as we head to Double Trouble. All clue values are doubled in this round.`,
    `It's time for Double Trouble! All the clues are worth twice as much here. ${VoiceLineVariable.LeaderName} has the lead with ${VoiceLineVariable.LeaderScore}.`,
    `Well played everyone. We're headed to Double Trouble! There's plenty of money on the board to take the lead from ${VoiceLineVariable.LeaderName}.`
];

export const START_ROUND_LEADER_VOICE_LINES = [
    `On to round ${VoiceLineVariable.RoundNumber}! ${VoiceLineVariable.LeaderName} is in the lead with ${VoiceLineVariable.LeaderScore}.`,
    `Here comes round ${VoiceLineVariable.RoundNumber}! ${VoiceLineVariable.LeaderName} is the one to catch.`
];

export const START_FINAL_ROUND_LEADER_VOICE_LINES = [
    `This is the last round! ${VoiceLineVariable.LeaderName} has the lead with ${VoiceLineVariable.LeaderScore}.`,
    `Here comes the final round! ${VoiceLineVariable.LeaderName} is the one to catch.`
];

export const TIED_GAME_OVER_VOICE_LINES = [
    "It's a tie! Well played everyone. Thanks for playing!",
    "We have a tie! Nobody gets to brag tonight. Thanks for playing!"
];

export const REVEAL_ALL_WAGER_CATEGORY_VOICE_LINE = `"${VoiceLineVariable.CategoryName}".`;

export const INTRODUCE_ALL_WAGER_CLUE_VOICE_LINES = ["And here's your final clue...", "Here's your final clue...", "Now, here's your final clue..."];

export const FIRST_WAGER_BONUS_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName} found our first Wild Wager in "${VoiceLineVariable.CategoryName}"! Best of luck.`,
    `And there's the first Wild Wager. ${VoiceLineVariable.ClueSelectorName} gets to wager on "${VoiceLineVariable.CategoryName}". Good luck.`,
    `And that's our first Wild Wager. Best of luck ${VoiceLineVariable.ClueSelectorName}.`,
    `${VoiceLineVariable.ClueSelectorName} found the first Wild Wager of the game in "${VoiceLineVariable.CategoryName}"! Good luck.`
];

export const SECOND_WAGER_BONUS_VOICE_LINES = [
    `And there's the second Wild Wager of the game. ${VoiceLineVariable.ClueSelectorName} gets to wager on "${VoiceLineVariable.CategoryName}". Good luck.`,
    `${VoiceLineVariable.ClueSelectorName} found the second Wild Wager of the game in "${VoiceLineVariable.CategoryName}"! Good luck.`
];

// for when there's exactly one more in this round
export const SECOND_TO_LAST_WAGER_BONUS_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName} found a Wild Wager in "${VoiceLineVariable.CategoryName}"! Just one more left on the board. Best of luck.`,
    `And that's another Wild Wager! There's only one more left on the board. Best of luck ${VoiceLineVariable.ClueSelectorName}.`
];

export const ANOTHER_WAGER_BONUS_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName} found another Wild Wager in "${VoiceLineVariable.CategoryName}"! Best of luck.`,
    `And there's another Wild Wager. ${VoiceLineVariable.ClueSelectorName} gets to wager on "${VoiceLineVariable.CategoryName}". Good luck.`
];

export const LAST_WAGER_BONUS_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName} found the last Wild Wager of the game in "${VoiceLineVariable.CategoryName}"! Best of luck.`,
    `And there's our final Wild Wager. ${VoiceLineVariable.ClueSelectorName} gets to wager on "${VoiceLineVariable.CategoryName}". Good luck.`,
    `And that's our last Wild Wager. Best of luck ${VoiceLineVariable.ClueSelectorName}.`,
    `${VoiceLineVariable.ClueSelectorName} found the last Wild Wager of the game in "${VoiceLineVariable.CategoryName}"! Good luck.`
];

const WHERE_TO_NEXT_VOICE_LINE = `Where to next ${VoiceLineVariable.ClueSelectorName}?`;

export const PROMPT_CLUE_SELECTION_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName}, your pick.`,
    `${VoiceLineVariable.ClueSelectorName} controls the board.`,
    `It's up to you ${VoiceLineVariable.ClueSelectorName}.`,
    `Go ahead ${VoiceLineVariable.ClueSelectorName}.`,
    `Where are we headed ${VoiceLineVariable.ClueSelectorName}?`,
    WHERE_TO_NEXT_VOICE_LINE,
    `It's all yours ${VoiceLineVariable.ClueSelectorName}.`
];

export const FIRST_PROMPT_CLUE_SELECTION_VOICE_LINES = PROMPT_CLUE_SELECTION_VOICE_LINES.filter(voiceLine => voiceLine !== WHERE_TO_NEXT_VOICE_LINE);

export const READ_CLUE_SELECTION_VOICE_LINE = `${VoiceLineVariable.CategoryName} for ${VoiceLineVariable.ClueValue}`;

export const CLEARED_CATEGORY_PROMPT_CLUE_SELECTION_VOICE_LINES = [
    `Nice work ${VoiceLineVariable.ClueSelectorName}, you cleared that whole category. Where to next?`,
    `You got every clue in that category ${VoiceLineVariable.ClueSelectorName}. The board is still yours.`,
    `${VoiceLineVariable.ClueSelectorName} swept ${VoiceLineVariable.CategoryName}. Well done! It's still your choice.`
];

export const TOSSUP_REVEAL_CLUE_DECISION_VOICE_LINES: Record<TriviaClueDecision, string[]> = {
    [TriviaClueDecision.Correct]: ["Correct!", "Right!", "Well done.", `Good.`, "That's the answer.", "That was it.", "That's right.", "You got it."],
    [TriviaClueDecision.Incorrect]: ["Incorrect.", "Sorry, no.", "That isn't it.", "No, I'm sorry.", "No, that isn't it.", "I'm afraid not."],
    [TriviaClueDecision.NeedsMoreDetail]: [
        `Be more specific, ${VoiceLineVariable.SpotlightResponderName}.`,
        "Could you be more specific?",
        "Could you add some detail?",
        `Could you please clarify, ${VoiceLineVariable.SpotlightResponderName}?`
    ]
};

export const ALL_PLAY_REVEAL_CLUE_DECISION_VOICE_LINES: Record<TriviaClueDecision, string[]> = {
    [TriviaClueDecision.Correct]: [
        `${VoiceLineVariable.SpotlightResponderName} got it.`,
        `Well done ${VoiceLineVariable.SpotlightResponderName}.`,
        `Nice one ${VoiceLineVariable.SpotlightResponderName}`,
        `That's right ${VoiceLineVariable.SpotlightResponderName}.`,
        `${VoiceLineVariable.SpotlightResponderName} knew it.`
    ],
    [TriviaClueDecision.Incorrect]: [
        `Sorry ${VoiceLineVariable.SpotlightResponderName}, that wasn't it.`,
        `Not this time, ${VoiceLineVariable.SpotlightResponderName}.`,
        `Sorry ${VoiceLineVariable.SpotlightResponderName}, that's not right.`
    ],
    [TriviaClueDecision.NeedsMoreDetail]: [] // all play/wager clues decisions can never be "needs more detail"
};

// these get heard once per player in every single game, so they're short. the wager is on screen for everyone to read
export const REVEAL_FIRST_FINAL_WAGER_VOICE_LINES = [
    `Let's start with ${VoiceLineVariable.SpotlightResponderName}.`,
    `${VoiceLineVariable.SpotlightResponderName}, you're up first.`
];

export const REVEAL_FINAL_WAGER_VOICE_LINES = [
    `${VoiceLineVariable.SpotlightResponderName}.`,
    `Next, ${VoiceLineVariable.SpotlightResponderName}.`,
    `On to ${VoiceLineVariable.SpotlightResponderName}.`
];

export const DISPLAY_CORRECT_ANSWER_VOICE_LINES = [
    `The correct answer was ${VoiceLineVariable.ClueAnswer}.`,
    `It was ${VoiceLineVariable.ClueAnswer}.`,
    `The answer was ${VoiceLineVariable.ClueAnswer}.`,
    `The answer there was ${VoiceLineVariable.ClueAnswer}.`,
    `${VoiceLineVariable.ClueAnswer} was the answer.`
];

// the last player who could have answered just missed it, so say that they were wrong before moving on
export const DISPLAY_CORRECT_ANSWER_AFTER_MISS_VOICE_LINES = [
    `No. It was ${VoiceLineVariable.ClueAnswer}.`,
    `Sorry, no. The answer was ${VoiceLineVariable.ClueAnswer}.`,
    `That's not it. It was ${VoiceLineVariable.ClueAnswer}.`,
    `No, we were looking for ${VoiceLineVariable.ClueAnswer}.`
];

export const NOBODY_BUZZED_VOICE_LINES = [
    `No takers. It was ${VoiceLineVariable.ClueAnswer}.`,
    `Nobody? It was ${VoiceLineVariable.ClueAnswer}.`,
    `Quiet room. The answer was ${VoiceLineVariable.ClueAnswer}.`,
    `Time's up. It was ${VoiceLineVariable.ClueAnswer}.`,
    `That one got past everyone. It was ${VoiceLineVariable.ClueAnswer}.`
];

// only heard when a decision is taking a while
export const CHECKING_RESPONSE_VOICE_LINES = ["Let me check that.", "One moment.", "Let's see."];

export const CLUE_SELECTION_NUDGE_VOICE_LINES = [
    `${VoiceLineVariable.ClueSelectorName}, the board's waiting on you.`,
    `Whenever you're ready, ${VoiceLineVariable.ClueSelectorName}.`,
    `${VoiceLineVariable.ClueSelectorName}, pick a clue on your phone.`,
    `Any category you like, ${VoiceLineVariable.ClueSelectorName}.`
];

export const RULING_REVERSED_VOICE_LINES = [
    `The room has spoken. That ruling is overturned for ${VoiceLineVariable.ReactionName}.`,
    `We've changed a ruling. ${VoiceLineVariable.ReactionName}, I've fixed your score.`,
    `My mistake. I've corrected ${VoiceLineVariable.ReactionName}'s score.`
];

export const PLAYED_ALONG_CORRECTLY_VOICE_LINES = [
    `${VoiceLineVariable.ReactionName} had it too, just for pride.`,
    `And with nothing on the line, ${VoiceLineVariable.ReactionName} also got it.`
];

// jokes wear out faster than anything else the host says, so these are aimed at the situation instead of the player, and there are plenty of them
export const HOST_REACTION_VOICE_LINES: Record<HostReaction, string[]> = {
    [HostReaction.BigWagerMiss]: [
        `That one stings. ${VoiceLineVariable.ReactionName} drops ${VoiceLineVariable.ReactionAmount}.`,
        `Ouch. ${VoiceLineVariable.ReactionAmount}, gone.`,
        `A brave wager. It cost ${VoiceLineVariable.ReactionName} ${VoiceLineVariable.ReactionAmount}.`,
        `There goes ${VoiceLineVariable.ReactionAmount}. Plenty left on the board though.`
    ],
    [HostReaction.LeadChange]: [
        `And ${VoiceLineVariable.ReactionName} takes the lead.`,
        `We have a new leader. It's ${VoiceLineVariable.ReactionName}.`,
        `That puts ${VoiceLineVariable.ReactionName} on top.`,
        `${VoiceLineVariable.ReactionName} moves into first.`,
        `New name at the top: ${VoiceLineVariable.ReactionName}.`
    ],
    [HostReaction.BackInTheBlack]: [
        `${VoiceLineVariable.ReactionName} is back in the black.`,
        `And ${VoiceLineVariable.ReactionName} is out of the red.`,
        `${VoiceLineVariable.ReactionName} is above zero again.`
    ],
    [HostReaction.LongStreak]: [
        `That's five straight for ${VoiceLineVariable.ReactionName}. Somebody stop them.`,
        `Five in a row. ${VoiceLineVariable.ReactionName} is running away with this board.`,
        `${VoiceLineVariable.ReactionName} again. That makes five in a row.`
    ],
    [HostReaction.Streak]: [
        `That's three straight for ${VoiceLineVariable.ReactionName}.`,
        `Three in a row for ${VoiceLineVariable.ReactionName}.`,
        `${VoiceLineVariable.ReactionName} is on a roll.`,
        `${VoiceLineVariable.ReactionName} is heating up.`
    ]
};

// said right before the final round, depending on whether second place can catch up without any help
export const CLOSE_FINAL_VOICE_LINES = [
    `${VoiceLineVariable.ReactionName} leads by ${VoiceLineVariable.ReactionAmount}, but second place can still catch up.`,
    `Only ${VoiceLineVariable.ReactionAmount} between first and second. This is anyone's game.`,
    `${VoiceLineVariable.ReactionName} is ahead by ${VoiceLineVariable.ReactionAmount}, but not by enough to relax.`
];

export const RUNAWAY_FINAL_VOICE_LINES = [
    `${VoiceLineVariable.ReactionName} can't be caught with a careful wager. Second place is wide open.`,
    `${VoiceLineVariable.ReactionName} has more than double anyone else. Only a reckless wager could change that.`
];

export const TIED_FINAL_VOICE_LINES = ["We're tied for first going into the final round.", "It's all square at the top."];

// everyone rushes through these, unless they're talking about the word itself: 'when "in" comes before "merciful"'
export const LITTLE_WORDS = [
    "a",
    "an",
    "and",
    "am",
    "are",
    "as",
    "at",
    "be",
    "been",
    "but",
    "by",
    "can",
    "could",
    "for",
    "from",
    "had",
    "has",
    "have",
    "he",
    "her",
    "him",
    "his",
    "i",
    "if",
    "in",
    "is",
    "it",
    "its",
    "me",
    "must",
    "my",
    "of",
    "on",
    "or",
    "our",
    "shall",
    "she",
    "should",
    "so",
    "some",
    "than",
    "that",
    "the",
    "their",
    "them",
    "there",
    "they",
    "this",
    "to",
    "up",
    "us",
    "was",
    "we",
    "were",
    "what",
    "when",
    "where",
    "which",
    "who",
    "will",
    "with",
    "would",
    "you",
    "your"
] as const;

export type LittleWord = (typeof LITTLE_WORDS)[number];
