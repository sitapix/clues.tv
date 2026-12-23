import { Input, type InputProps } from "@chakra-ui/react";
import { parseSessionName } from "jparty-shared";

interface SessionNameInputProps extends Omit<InputProps, "value" | "onChange"> {
    value: string;
    onChange: (sessionName: string) => void;
}

// only lets you type what could really be in a game code
export default function SessionNameInput({ value, onChange, ...props }: SessionNameInputProps) {
    return (
        <Input
            {...props}
            value={value}
            onChange={e => onChange(parseSessionName(e.target.value))}
            autoCapitalize={"characters"}
            autoComplete={"off"}
            autoCorrect={"off"}
            spellCheck={false}
        />
    );
}
