
import { Box, Text } from "@chakra-ui/react";
import { PlayerResponseType, TriviaCategory, TriviaClue } from "jparty-shared";
import { useContext } from "react";

import HostScoreStrip from "./HostScoreStrip";
import ResponderInfo from "./ResponderInfo";
import FitText from "../common/FitText";
import { LayoutContext } from "../common/Layout";

import "../../style/components/HostWager.css";

interface HostWagerProps {
    triviaCategory: TriviaCategory,
    triviaClue: TriviaClue,
    numSubmittedResponders?: number,
    numResponders?: number
}

export default function HostWager({ triviaCategory, triviaClue, numSubmittedResponders, numResponders }: HostWagerProps) {
    const context = useContext(LayoutContext);

    const spotlightResponder = context.spotlightResponderID ? context.sessionPlayers[context.spotlightResponderID] : undefined;

    return (
        <Box id={"wager"}>
            <Text fontSize={"2em"} flexShrink={0}>The category is</Text>

            <Box id={"wager-category"}>
                <FitText text={triviaCategory.name} maxFontSizeEm={10} minFontSizeEm={2} className={"category-text"} />
            </Box>

            <Box height={"7.5em"} flexShrink={0}>
                <ResponderInfo triviaClue={triviaClue} responder={spotlightResponder} responseType={PlayerResponseType.Wager}
                    numSubmittedResponders={numSubmittedResponders} numResponders={numResponders} />
            </Box>

            <HostScoreStrip />
        </Box>
    );
}
