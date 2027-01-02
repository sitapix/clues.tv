// what someone has typed so far. it's text and not a number, so that taking the 4 out of $4,000 leaves room for a 5 in the same place
export interface WagerInput {
    digits: string;
    // how many digits are in front of the cursor
    cursor: number;
    // the next digit starts over, like on a calculator. nobody who just used the slider wants to add a digit to that
    isReplacing: boolean;
    isSelected: boolean;
}

// the slider only stops at amounts that someone would actually pick
const SLIDER_STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

// any more than this, and a thumb can't tell them apart
const MAX_SLIDER_STOPS = 30;

// this close to the end is all in
const ALL_IN_STEPS = 0.4;

export function createWagerInput(digits = ""): WagerInput {
    return { digits, cursor: digits.length, isReplacing: true, isSelected: false };
}

// undefined until they've picked something. that's not the same as $0
export function getWagerAmount({ digits }: WagerInput) {
    return digits ? Number(digits) : undefined;
}

// returns undefined if that would be more than they can wager
export function typeDigit(input: WagerInput, digit: string, maxWager: number): WagerInput | undefined {
    const { digits, cursor } = input.isReplacing ? { digits: "", cursor: 0 } : input;
    const typed = digits.slice(0, cursor) + digit + digits.slice(cursor);
    const trimmed = typed.replace(/^0+(?=\d)/, "");

    if (Number(trimmed) > maxWager) {
        return undefined;
    }

    return { digits: trimmed, cursor: Math.max(cursor + 1 - (typed.length - trimmed.length), 0), isReplacing: false, isSelected: false };
}

export function eraseDigit({ digits, cursor, isSelected }: WagerInput): WagerInput {
    if (isSelected) {
        return { digits: "", cursor: 0, isReplacing: false, isSelected: false };
    }

    const newCursor = Math.max(cursor - 1, 0);
    return { digits: digits.slice(0, newCursor) + digits.slice(cursor), cursor: newCursor, isReplacing: false, isSelected: false };
}

export function moveCursor({ digits }: WagerInput, cursor: number): WagerInput {
    return { digits, cursor: Math.min(Math.max(cursor, 0), digits.length), isReplacing: false, isSelected: false };
}

export function selectWager({ digits }: WagerInput): WagerInput {
    return { digits, cursor: digits.length, isReplacing: true, isSelected: !!digits };
}

// someone with $200 needs a lot smaller steps than someone with $20,000
export function getSliderStep(maxWager: number) {
    return SLIDER_STEPS.find(step => maxWager / step <= MAX_SLIDER_STOPS) ?? Math.ceil(maxWager / MAX_SLIDER_STOPS / 1000) * 1000;
}

export function snapToSlider(amount: number, maxWager: number) {
    const step = getSliderStep(maxWager);

    if (maxWager - amount < step * ALL_IN_STEPS) {
        return maxWager;
    }

    return Math.min(Math.max(Math.round(amount / step) * step, 0), maxWager);
}

// the next stop in either direction, from wherever they are now
export function stepSlider(amount: number, direction: 1 | -1, maxWager: number) {
    const step = getSliderStep(maxWager);
    const next = direction > 0 ? (Math.floor(amount / step) + 1) * step : (Math.ceil(amount / step) - 1) * step;
    return Math.min(Math.max(next, 0), maxWager);
}
