import { Input, type InputProps } from "@chakra-ui/react";
import { parseSessionName } from "jparty-shared";
import type { Ref } from "react";

interface SessionNameInputProps extends Omit<InputProps, "value" | "onChange"> {
    value: string;
    onChange: (sessionName: string) => void;
    inputRef?: Ref<HTMLInputElement>;
}

// only lets you type what could really be in a game code
export default function SessionNameInput({ value, onChange, inputRef, ...props }: SessionNameInputProps) {
    return (
        <Input
            {...props}
            ref={inputRef}
            value={value}
            // there's no room for any more letters once it's full, so typing starts over instead
            onFocus={e => e.target.select()}
            onChange={e => onChange(parseSessionName(e.target.value))}
            autoCapitalize={"characters"}
            autoComplete={"off"}
            autoCorrect={"off"}
            spellCheck={false}
        />
    );
}
