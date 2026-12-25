import { Box, Text } from "@chakra-ui/react";
import { PlayerResponseType, type TriviaCategory, type TriviaClue } from "clues-shared";

import HostScoreStrip from "./HostScoreStrip";
import ResponderInfo from "./ResponderInfo";
import FitText from "../common/FitText";
import { useClueView } from "../../session/session-context";

import "../../style/components/HostWager.css";

interface HostWagerProps {
    triviaCategory: TriviaCategory;
    triviaClue: TriviaClue;
    numSubmittedResponders?: number;
    numResponders?: number;
}

export default function HostWager({ triviaCategory, triviaClue, numSubmittedResponders, numResponders }: HostWagerProps) {
    const { spotlightResponder } = useClueView();

    return (
        <Box id={"wager"}>
            <Text fontSize={"2em"} flexShrink={0}>
                The category is
            </Text>

            <Box id={"wager-category"}>
                <FitText text={triviaCategory.name} maxFontSizeEm={10} minFontSizeEm={2} canScroll={false} className={"category-text"} />
            </Box>

            <Box height={"7.5em"} flexShrink={0}>
                <ResponderInfo
                    triviaClue={triviaClue}
                    responder={spotlightResponder}
                    responseType={PlayerResponseType.Wager}
                    numSubmittedResponders={numSubmittedResponders}
                    numResponders={numResponders}
                />
            </Box>

            <HostScoreStrip />
        </Box>
    );
}
