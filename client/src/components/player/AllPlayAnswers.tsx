import { Box, Text } from "@chakra-ui/react";
import { type Player, type SocketID, TriviaClueDecision } from "clues-shared";
import { FaCheck, FaTimes } from "react-icons/fa";

import { formatPlayerName } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

interface AllPlayAnswersProps {
    players: [SocketID, Player][];
}

// one line for each player, so that all of them fit underneath the clue
export default function AllPlayAnswers({ players }: AllPlayAnswersProps) {
    const { ownPlayerID } = useSession();

    return (
        <Box as={"ul"} className={"all-play-answers"} aria-label={"Everyone's answers"}>
            {players.map(([playerID, { clientID, name, clueDecisionInfo: info }]) => {
                const isCorrect = info?.decision === TriviaClueDecision.Correct;
                const RulingIcon = isCorrect ? FaCheck : FaTimes;

                return (
                    <Box as={"li"} key={clientID} className={"all-play-answer"}>
                        <Box className={`score-change ${isCorrect ? "correct" : "incorrect"}`}>
                            <RulingIcon aria-label={isCorrect ? "Right" : "Wrong"} />
                        </Box>
                        <Text className={"all-play-answer-name muted-text"}>{playerID === ownPlayerID ? "You" : formatPlayerName(name)}</Text>
                        <Text className={`all-play-answer-response ${info?.response ? "" : "muted-text"}`}>{info?.response || "No answer"}</Text>
                    </Box>
                );
            })}
        </Box>
    );
}
