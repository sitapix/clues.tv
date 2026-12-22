import { VoiceType } from "jparty-shared";

import { LocalStorageKey } from "../misc/ui-constants";

// the voices that are built in to this browser. which ones we get is different on every device

const FEMININE_VOICE_NAME_HINTS = [
    "female",
    "zira",
    "hazel",
    "susan",
    "heera",
    "catherine",
    "samantha",
    "victoria",
    "karen",
    "moira",
    "tessa",
    "fiona",
    "kate",
    "serena",
    "allison",
    "ava",
    "nicky",
    "zoe",
    "aria",
    "jenny",
    "michelle",
    "libby",
    "sonia",
    "natasha",
    "clara",
    "emma",
    "olivia",
    "amber",
    "ashley",
    "elizabeth",
    "emily",
    "jane",
    "molly",
    "sara",
    "stephanie",
    "salli",
    "joanna",
    "kendra",
    "kimberly",
    "ivy",
    "anna",
    "flo",
    "sandy",
    "shelley",
    "martha"
];

const MASCULINE_VOICE_NAME_HINTS = [
    "male",
    "david",
    "mark",
    "george",
    "james",
    "richard",
    "ravi",
    "sean",
    "alex",
    "daniel",
    "fred",
    "aaron",
    "arthur",
    "gordon",
    "rishi",
    "oliver",
    "liam",
    "ryan",
    "guy",
    "christopher",
    "eric",
    "brandon",
    "jacob",
    "roger",
    "steffan",
    "thomas",
    "william",
    "matthew",
    "grandpa",
    "reed",
    "eddy"
];

export interface ClassicVoiceGroups {
    masculine: SpeechSynthesisVoice[];
    feminine: SpeechSynthesisVoice[];
}

export function getSpeechSynthesisVoices(): SpeechSynthesisVoice[] {
    if (!window.speechSynthesis) {
        return [];
    }

    try {
        return window.speechSynthesis.getVoices() || [];
    } catch (e) {
        return [];
    }
}

export function getAvailableClassicVoices(): ClassicVoiceGroups {
    const groups: ClassicVoiceGroups = { masculine: [], feminine: [] };

    const seenVoiceURIs = new Set<string>();

    for (const voice of getSpeechSynthesisVoices()) {
        if (!voice.lang.toLowerCase().startsWith("en") || seenVoiceURIs.has(voice.voiceURI)) {
            continue;
        }

        seenVoiceURIs.add(voice.voiceURI);

        const name = voice.name.toLowerCase();

        // check feminine hints first: "female" contains "male"
        if (FEMININE_VOICE_NAME_HINTS.some(hint => name.includes(hint))) {
            groups.feminine.push(voice);
        } else if (MASCULINE_VOICE_NAME_HINTS.some(hint => name.includes(hint))) {
            groups.masculine.push(voice);
        }
    }

    for (const group of [groups.masculine, groups.feminine]) {
        group.sort((a: SpeechSynthesisVoice, b: SpeechSynthesisVoice) => a.name.localeCompare(b.name));
    }

    return groups;
}

export function getClassicVoiceOverrideURI(): string {
    return localStorage[LocalStorageKey.ClassicVoiceURI] || "";
}

export function updateClassicVoiceOverrideURI(voiceURI: string) {
    if (voiceURI) {
        localStorage[LocalStorageKey.ClassicVoiceURI] = voiceURI;
    } else {
        localStorage.removeItem(LocalStorageKey.ClassicVoiceURI);
    }
}

// these Google voices will only be available while using Chrome. use them if we possibly can, the alternative default will be whatever
// is built in to this client's device
const PREFERRED_CLASSIC_VOICE_URIS: { [key in VoiceType]?: string } = {
    [VoiceType.ClassicMasculine]: "Google UK English Male",
    [VoiceType.ClassicFeminine]: "Google UK English Female"
};

export function getAutomaticClassicVoice(voiceType: VoiceType) {
    const voiceGroups = getAvailableClassicVoices();
    const voiceGroup = voiceType === VoiceType.ClassicFeminine ? voiceGroups.feminine : voiceGroups.masculine;
    const preferredVoiceURI = PREFERRED_CLASSIC_VOICE_URIS[voiceType];

    return voiceGroup.find(voice => voice.voiceURI === preferredVoiceURI) || voiceGroup[0];
}

export function getSpeechSynthesisVoice(voiceType: VoiceType) {
    const voices = getSpeechSynthesisVoices();
    if (!voices.length) {
        return;
    }

    const overrideURI = getClassicVoiceOverrideURI();
    if (overrideURI) {
        const overrideVoice = voices.find(voice => voice.voiceURI === overrideURI);
        if (overrideVoice) {
            return overrideVoice;
        }
    }

    return getAutomaticClassicVoice(voiceType) || voices[0];
}
