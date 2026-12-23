import { ArrowBackIcon } from "@chakra-ui/icons";
import { Button } from "@chakra-ui/react";

import { Layer } from "../../misc/ui-constants";

interface PlayerBackButtonProps {
    label: string;
    isDisabled?: boolean;
    onClick: () => void;
}

// across from the menu button, which is where everyone looks for a way out
export default function PlayerBackButton({ label, isDisabled = false, onClick }: PlayerBackButtonProps) {
    return (
        <Button onClick={onClick} isDisabled={isDisabled} leftIcon={<ArrowBackIcon />} zIndex={Layer.Middle} className={"secondary-button back-button"}>
            {label}
        </Button>
    );
}
