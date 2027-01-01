import { Box, Text } from "@chakra-ui/react";
import type { ClueAppeal } from "clues-shared";
import { useEffect, useRef, useState } from "react";
import { CSSTransition } from "react-transition-group";

import { formatPlayerName } from "../../misc/client-utils";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/HostAppeal.css";

// the board has to shrink to make room for this, and it covers up a clue's category, so it only stays for long enough to read.
// that's also at least as long as the next clue waits for it (see pacing.ts)
const APPEAL_DURATION_MS = 10000;

// anyone can vote from their phone, but the whole room should get to argue about it
export default function HostAppeal({ appeal }: { appeal: ClueAppeal | undefined }) {
    const appealRef = useRef(null);
    const lastAppealRef = useRef(appeal);
    const [isVisible, setIsVisible] = useState(false);

    // hold on to the last one so that there's still something to show as it leaves
    if (appeal) {
        lastAppealRef.current = appeal;
    }

    // the server sends the same thing over and over, so only pay attention if something is different
    // biome-ignore lint/correctness/useExhaustiveDependencies: compares what's in the appeal, because it's a new object every time
    useEffect(() => {
        setIsVisible(!!appeal);

        if (!appeal) {
            return undefined;
        }

        const timeout = setTimeout(() => setIsVisible(false), APPEAL_DURATION_MS);
        return () => clearTimeout(timeout);
    }, [JSON.stringify(appeal)]);

    const shownAppeal = appeal || lastAppealRef.current;

    return (
        <CSSTransition nodeRef={appealRef} in={isVisible} timeout={200} classNames={"host-appeal"} appear mountOnEnter unmountOnExit>
            <Box ref={appealRef} id={"host-appeal"} className={"screen"} zIndex={Layer.Middle} role={"status"}>
                {shownAppeal && (
                    <>
                        <Text className={"title-text"} fontSize={"1.4em"}>
                            {shownAppeal.isOverturned ? "Ruling overturned!" : `Overturn it? ${shownAppeal.numVotes} of ${shownAppeal.numVotesNeeded} votes`}
                        </Text>

                        <Text fontSize={"1.25em"} noOfLines={1}>
                            {formatPlayerName(shownAppeal.playerName)}
                            {shownAppeal.numOthers > 0 && ` and ${shownAppeal.numOthers} ${shownAppeal.numOthers === 1 ? "other" : "others"}`}{" "}
                            {shownAppeal.response ? (
                                <>
                                    said <b>"{shownAppeal.response}"</b>
                                </>
                            ) : (
                                "didn't answer"
                            )}
                            , {shownAppeal.isOverturned ? "now " : ""}ruled {shownAppeal.wasRuledCorrect !== shownAppeal.isOverturned ? "correct" : "incorrect"}
                        </Text>

                        {shownAppeal.correctAnswer && (
                            <Text fontSize={"1.25em"} noOfLines={1}>
                                Correct answer: <b>{shownAppeal.correctAnswer}</b>
                            </Text>
                        )}
                    </>
                )}
            </Box>
        </CSSTransition>
    );
}
