import {
    Box,
    Flex,
    Input,
    RangeSlider,
    RangeSliderFilledTrack,
    RangeSliderThumb,
    RangeSliderTrack,
    Slider,
    SliderFilledTrack,
    SliderThumb,
    SliderTrack,
    Text
} from "@chakra-ui/react";
import { TriviaGameSettings } from "clues-shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { NO_AUTOFILL } from "../../misc/no-autofill";

const SLIDER_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);

interface SettingSliderProps {
    label: string;
    value: number;
    displayValue: string;
    min?: number;
    max?: number;
    step?: number;
    isDisabled?: boolean;
    onChange: (value: number) => void;
    onChangeEnd?: ((value: number) => void) | undefined;
    // sits right next to the slider
    button?: ReactNode;
    endButton?: ReactNode;
}

export function SettingSlider({
    label,
    value,
    displayValue,
    min = 0,
    max = 100,
    step = 1,
    isDisabled = false,
    onChange,
    onChangeEnd,
    button,
    endButton
}: SettingSliderProps) {
    return (
        <Box className={"setting"}>
            <Flex className={"setting-row"}>
                <Text className={"setting-name"}>{label}</Text>
                <Text className={"setting-value"}>{displayValue}</Text>
            </Flex>

            <Flex alignItems={"center"} gap={"var(--space-together)"}>
                {button}
                <Slider
                    aria-label={label}
                    aria-valuetext={displayValue}
                    value={value}
                    min={min}
                    max={max}
                    step={step}
                    isDisabled={isDisabled}
                    onChange={onChange}
                    {...(onChangeEnd && { onChangeEnd })}
                    // chakra only says that a change is over when it was made with a pointer
                    onKeyUp={e => SLIDER_KEYS.has(e.key) && onChangeEnd?.(value)}
                >
                    <SliderTrack>
                        <SliderFilledTrack />
                    </SliderTrack>
                    <SliderThumb />
                </Slider>
                {endButton}
            </Flex>
        </Box>
    );
}

interface ClueYearSliderProps {
    minClueYear: number;
    maxClueYear: number;
    isDisabled?: boolean;
    onChangeEnd: (minClueYear: number, maxClueYear: number) => void;
}

export function ClueYearSlider({ minClueYear, maxClueYear, isDisabled = false, onChangeEnd }: ClueYearSliderProps) {
    // a new set of categories gets picked every time this changes, so wait until they let go
    const [years, setYears] = useState([minClueYear, maxClueYear]);
    const isChangingRef = useRef(false);

    useEffect(() => {
        setYears([minClueYear, maxClueYear]);
    }, [minClueYear, maxClueYear]);

    const handleChange = (newYears: number[]) => {
        isChangingRef.current = true;
        setYears(newYears);
    };

    // once someone has used their keyboard, chakra also calls this whenever the years change for any other reason, like choosing a
    // preset. passing those on would put the old years back, over and over
    const handleChangeEnd = ([newMinClueYear = minClueYear, newMaxClueYear = maxClueYear]: number[]) => {
        if (isChangingRef.current) {
            isChangingRef.current = false;
            onChangeEnd(newMinClueYear, newMaxClueYear);
        }
    };

    return (
        <Box className={"setting range"}>
            <Flex className={"setting-row"}>
                <Text className={"setting-name"}>Clues from</Text>
                <Text className={"setting-value"}>{years[0] === years[1] ? years[0] : `${years[0]} to ${years[1]}`}</Text>
            </Flex>

            <RangeSlider
                aria-label={["Earliest year", "Latest year"]}
                value={years}
                min={TriviaGameSettings.MIN_CLUE_YEAR}
                max={TriviaGameSettings.MAX_CLUE_YEAR}
                isDisabled={isDisabled}
                onChange={handleChange}
                onChangeEnd={handleChangeEnd}
            >
                <RangeSliderTrack>
                    <RangeSliderFilledTrack />
                </RangeSliderTrack>
                <RangeSliderThumb index={0} />
                <RangeSliderThumb index={1} />
            </RangeSlider>
        </Box>
    );
}

interface SettingStepperProps {
    label: string;
    description?: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    isDisabled?: boolean;
    onChange: (value: number) => void;
}

export function SettingStepper({ label, description, value, min, max, step = 1, isDisabled = false, onChange }: SettingStepperProps) {
    // whatever is being typed right now. it isn't necessarily a number that we can use yet
    const [draft, setDraft] = useState<string | undefined>();

    const update = (newValue: number) => {
        setDraft(undefined);
        onChange(Math.min(Math.max(newValue, min), max));
    };

    const handleType = (text: string) => {
        setDraft(text);

        if (/^\d+$/.test(text) && parseInt(text, 10) >= min && parseInt(text, 10) <= max) {
            onChange(parseInt(text, 10));
        }
    };

    return (
        <Flex className={"setting setting-row"} alignItems={"center"} gap={"1em"}>
            <Box textAlign={"left"}>
                <Text className={"setting-name"}>{label}</Text>
                {description && <Text className={"setting-description"}>{description}</Text>}
            </Box>

            <Flex className={"stepper"}>
                <button type={"button"} aria-label={`Less: ${label}`} disabled={isDisabled || value <= min} onClick={() => update(value - step)}>
                    −
                </button>
                <Input
                    {...NO_AUTOFILL}
                    aria-label={label}
                    inputMode={"numeric"}
                    value={draft ?? value}
                    isDisabled={isDisabled}
                    variant={"unstyled"}
                    onChange={e => handleType(e.target.value)}
                    onBlur={() => setDraft(undefined)}
                />
                <button type={"button"} aria-label={`More: ${label}`} disabled={isDisabled || value >= max} onClick={() => update(value + step)}>
                    +
                </button>
            </Flex>
        </Flex>
    );
}

interface ChoiceButtonProps {
    isSelected?: boolean;
    isDisabled?: boolean;
    onClick: () => void;
    title?: string;
    children: ReactNode;
}

export function ChoiceButton({ isSelected, isDisabled, onClick, title, children }: ChoiceButtonProps) {
    return (
        <button type={"button"} className={"choice-button"} title={title} aria-pressed={isSelected} disabled={isDisabled} onClick={onClick}>
            {children}
        </button>
    );
}
