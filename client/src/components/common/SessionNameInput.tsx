import { Input, type InputProps } from "@chakra-ui/react";
import { parseSessionName } from "clues-shared";
import { type RefObject, useRef } from "react";

import { NO_AUTOFILL } from "../../misc/no-autofill";
import { useFocusOnMount } from "../../misc/still-page";

interface SessionNameInputProps extends Omit<InputProps, "value" | "onChange"> {
    value: string;
    onChange: (sessionName: string) => void;
    inputRef?: RefObject<HTMLInputElement | null>;
}

// only lets you type what could really be in a game code
export default function SessionNameInput({ value, onChange, inputRef, autoFocus = false, ...props }: SessionNameInputProps) {
    const ownRef = useRef<HTMLInputElement>(null);
    const ref = inputRef ?? ownRef;
    useFocusOnMount(ref, autoFocus);

    return (
        <Input
            {...NO_AUTOFILL}
            {...props}
            ref={ref}
            value={value}
            // there's no room for any more letters once it's full, so typing starts over instead
            onFocus={e => e.target.select()}
            onChange={e => onChange(parseSessionName(e.target.value))}
            autoCapitalize={"characters"}
            autoCorrect={"off"}
            spellCheck={false}
        />
    );
}
