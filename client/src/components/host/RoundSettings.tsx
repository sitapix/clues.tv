import { Button, Select, Text } from "@chakra-ui/react";
import { getEnumValues, isEnumValue, TriviaClueBonus, TriviaRoundSettings, TriviaRoundType } from "jparty-shared";

import { SettingStepper } from "./HostControls";
import { formatDollarValueString } from "../../misc/client-utils";
import { TRIVIA_CLUE_BONUS_DESCRIPTIONS, TRIVIA_CLUE_BONUS_DISPLAY_NAMES, TRIVIA_ROUND_TYPE_DISPLAY_NAMES } from "../../misc/ui-constants";

const CLUE_VALUE_BUTTON_STEP = 100;

const ROUND_TYPES = getEnumValues(TriviaRoundType);
const CLUE_BONUSES = getEnumValues(TriviaClueBonus).filter(clueBonus => clueBonus !== TriviaClueBonus.None);

interface RoundSettingsProps {
    roundSettings: TriviaRoundSettings;
    isDisabled: boolean;
    updateRoundSettings: (update: (roundSettings: TriviaRoundSettings) => void) => void;
    deleteRound?: (() => void) | undefined;
}

export default function RoundSettings({ roundSettings, isDisabled, updateRoundSettings, deleteRound }: RoundSettingsProps) {
    const { numCategories, numClues, clueValueStep } = roundSettings;
    const exampleValues = [1, 2, 3]
        .slice(0, numClues)
        .map(row => formatDollarValueString(row * clueValueStep))
        .join(", ");

    const selectRoundType = (type: number) => {
        if (isEnumValue(TriviaRoundType, type)) {
            updateRoundSettings(settings => (settings.type = type));
        }
    };

    return (
        <>
            {/* there's nothing to choose from until there's more than one */}
            {ROUND_TYPES.length > 1 && (
                <Select
                    aria-label={"Round type"}
                    isDisabled={isDisabled}
                    value={roundSettings.type}
                    onChange={e => selectRoundType(parseInt(e.target.value, 10))}
                >
                    {ROUND_TYPES.map(roundType => (
                        <option key={roundType} value={roundType}>
                            {TRIVIA_ROUND_TYPE_DISPLAY_NAMES[roundType]}
                        </option>
                    ))}
                </Select>
            )}

            <SettingStepper
                label={"Categories"}
                value={numCategories}
                isDisabled={isDisabled}
                min={TriviaRoundSettings.MIN_NUM_CATEGORIES_PER_ROUND}
                max={TriviaRoundSettings.MAX_NUM_CATEGORIES_PER_ROUND}
                onChange={value => updateRoundSettings(settings => (settings.numCategories = value))}
            />

            <SettingStepper
                label={"Clues per category"}
                value={numClues}
                isDisabled={isDisabled}
                min={TriviaRoundSettings.MIN_NUM_CLUES_PER_CATEGORY}
                max={TriviaRoundSettings.MAX_NUM_CLUES_PER_CATEGORY}
                onChange={value => updateRoundSettings(settings => (settings.numClues = value))}
            />

            <SettingStepper
                label={"Clue values"}
                description={`${exampleValues}${numClues > 3 ? "..." : ""}`}
                value={clueValueStep}
                isDisabled={isDisabled}
                min={TriviaRoundSettings.MIN_CLUE_VALUE_STEP}
                max={TriviaRoundSettings.MAX_CLUE_VALUE_STEP}
                step={CLUE_VALUE_BUTTON_STEP}
                onChange={value => updateRoundSettings(settings => (settings.clueValueStep = value))}
            />

            {CLUE_BONUSES.map(clueBonus => (
                <SettingStepper
                    key={clueBonus}
                    label={TRIVIA_CLUE_BONUS_DISPLAY_NAMES[clueBonus]}
                    description={TRIVIA_CLUE_BONUS_DESCRIPTIONS[clueBonus]}
                    value={roundSettings.clueBonusCounts[clueBonus] || 0}
                    isDisabled={isDisabled}
                    min={0}
                    max={Math.max(roundSettings.getTotalNumClues() - roundSettings.getTotalNumCluesWithAnyBonus(clueBonus), 0)}
                    onChange={value => updateRoundSettings(settings => (settings.clueBonusCounts[clueBonus] = value))}
                />
            ))}

            {roundSettings.areClueBonusCountsInvalid() && (
                <Text className={"error-text"} role={"alert"}>
                    There are more bonuses than clues in this round
                </Text>
            )}

            {!isDisabled && deleteRound && (
                <Button onClick={deleteRound} className={"quiet-button"} size={"sm"} alignSelf={"flex-end"}>
                    Remove this round
                </Button>
            )}
        </>
    );
}
