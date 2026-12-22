
import { VoiceType } from "jparty-shared";

// can the server read this voice's lines out loud by itself? any other voice is up to the host's browser
export function shouldStreamVoiceAudio(voiceType: VoiceType) {
    if (!process.env.USE_OPENAI_TTS) {
        return false;
    }

    return (voiceType === VoiceType.ModernMasculine) || (voiceType === VoiceType.ModernFeminine);
}
