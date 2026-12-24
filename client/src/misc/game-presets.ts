import { getPresetGameSettings, TriviaGameSettingsPreset } from "jparty-shared";

const getMinutes = (preset: TriviaGameSettingsPreset) => getPresetGameSettings(preset).getEstimatedGameDuration();

// the games that anyone can pick without having to change any settings
export const GAME_PRESETS = [
    { preset: TriviaGameSettingsPreset.Normal, name: "Normal", description: `About ${getMinutes(TriviaGameSettingsPreset.Normal)} min` },
    { preset: TriviaGameSettingsPreset.Party, name: "Party", description: `Easy, about ${getMinutes(TriviaGameSettingsPreset.Party)} min` }
];
