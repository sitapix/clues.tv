
import { getRandomChoice } from "jparty-shared";

// a joke is only funny the first time. remember which ones each host has already heard, even if they start a new game
const MAX_REMEMBERED_HOSTS = 1000;
const usedVoiceLines = new Map<string, Set<string>>();

export function chooseFreshVoiceLine(hostClientID: string, voiceLines: string[]) {
    let usedLines = usedVoiceLines.get(hostClientID);

    if (!usedLines) {
        if (usedVoiceLines.size >= MAX_REMEMBERED_HOSTS) {
            usedVoiceLines.clear();
        }

        usedLines = new Set();
        usedVoiceLines.set(hostClientID, usedLines);
    }

    let freshLines = voiceLines.filter(voiceLine => !usedLines.has(voiceLine));

    // they've heard all of these, so start over
    if (!freshLines.length) {
        voiceLines.forEach(voiceLine => usedLines.delete(voiceLine));
        freshLines = voiceLines;
    }

    const voiceLine = getRandomChoice(freshLines);
    usedLines.add(voiceLine);

    return voiceLine;
}
