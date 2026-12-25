import { Box, Flex, Text } from "@chakra-ui/react";
import { PlayerSocket, PlayerState, ServerSocket, SessionAnnouncement, SessionState, type TriviaCategory, type TriviaClue } from "clues-shared";
import { useEffect, useState } from "react";

import PlayerDecisions from "./PlayerDecisions";
import PlayerStatus, { type PlayerStatusInfo } from "./PlayerStatus";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { SESSION_ANNOUNCEMENT_DETAILS, SESSION_ANNOUNCEMENT_MESSAGES } from "../../misc/ui-constants";
import { onServerEvent } from "../../session/server-events";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerClueSelection.css";

// the entire board fits on a phone, so any clue is only one tap away. without a big screen, it's also here while someone else is picking
export default function PlayerClueSelection() {
    const {
        sessionPlayers,
        sessionState,
        ownPlayerID,
        triviaRound,
        categoryIndex: pickedCategoryIndex,
        clueIndex: pickedClueIndex,
        announcement
    } = useSession();
    const { isShowingPick: isPickOnScreen, isBoardOpen } = useClueView();

    // the clue is already up by the time this is on its way out. don't let go of the pick for that last moment
    const isShowingPick = isPickOnScreen || !isBoardOpen;

    const isPicking =
        !isShowingPick && sessionState === SessionState.PromptClueSelection && sessionPlayers[ownPlayerID]?.state === PlayerState.PromptClueSelection;

    // nobody's prompted to pick anymore by the time we find out what they picked
    const currentPickerID = Object.keys(sessionPlayers).find(playerID => sessionPlayers[playerID]?.state === PlayerState.PromptClueSelection);
    const [lastPickerID, setLastPickerID] = useState(currentPickerID);

    if (currentPickerID && currentPickerID !== lastPickerID) {
        setLastPickerID(currentPickerID);
    }

    // everyone else is waiting, and someone else gets to pick if this goes on for too long
    const [wasNudged, setWasNudged] = useState(false);
    useEffect(() => onServerEvent(ServerSocket.NudgeClueSelector, () => setWasNudged(true)), []);

    if (wasNudged && !isPicking) {
        setWasNudged(false);
    }

    const pickerID = currentPickerID ?? lastPickerID;
    const picker = pickerID ? sessionPlayers[pickerID] : undefined;
    const pickerName = pickerID === ownPlayerID ? "You" : picker && formatPlayerName(picker.name);

    const getStatus = (): PlayerStatusInfo => {
        // we hear about everyone's state right before our own prompt
        if (isPicking || (!isShowingPick && currentPickerID === ownPlayerID)) {
            return { title: "Your pick!", detail: wasNudged ? "Everyone's waiting for you" : "Tap an amount", tone: "yours" };
        }

        if (!isShowingPick) {
            return { title: currentPickerID ? `${pickerName} is picking` : "Picking the next clue" };
        }

        const announcementMessage = announcement !== undefined && SESSION_ANNOUNCEMENT_MESSAGES[announcement];

        if (announcementMessage) {
            const isFound = announcement === SessionAnnouncement.ClueBonusWager && pickerName;

            if (isFound) {
                return { title: announcementMessage, detail: `${pickerName} found it` };
            }

            // there's only room for one line above the board. they'll hear about wrong guesses when it's time to answer
            const isAllPlay = announcement === SessionAnnouncement.ClueBonusAllPlay;
            return { title: announcementMessage, detail: isAllPlay ? "Everyone answers, no buzzing" : SESSION_ANNOUNCEMENT_DETAILS[announcement] };
        }

        // the board already says which one it was. we wouldn't know who picked it if we only just got here
        return { title: pickerName ? `${pickerName} picked` : "Get ready" };
    };

    const getClueValue = (clue: TriviaClue, categoryIndex: number, clueIndex: number) => {
        const isPicked = isShowingPick && categoryIndex === pickedCategoryIndex && clueIndex === pickedClueIndex;
        const isPlayed = clue.completed && !isPicked;
        const className = `clue-value-button score-text ${isPlayed ? "played" : ""} ${isPicked ? "picked" : ""}`;
        const value = !isPlayed && <span className={isPicked ? "" : "gold-text"}>{formatDollarValueString(clue.value)}</span>;

        // these aren't ours to pick, so they shouldn't act like buttons
        if (!isPicking) {
            return (
                <div key={clueIndex} className={className}>
                    {value}
                    {(isPlayed || isPicked) && <span className={"visually-hidden"}>{isPlayed ? "Already played" : "Picked"}</span>}
                </div>
            );
        }

        return (
            <button
                type={"button"}
                key={clueIndex}
                className={className}
                disabled={clue.completed}
                onClick={() => socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex)}
                aria-label={clue.completed ? "Already played" : formatDollarValueString(clue.value)}
            >
                {value}
            </button>
        );
    };

    return (
        <Flex className={`clue-selection ${isPicking ? "" : "watching"}`}>
            {triviaRound?.categories.map(
                (category: TriviaCategory, categoryIndex: number) =>
                    // picking the last clue of a category shouldn't make it disappear before anyone sees which one it was
                    (!category.completed || (isShowingPick && categoryIndex === pickedCategoryIndex)) && (
                        <Box
                            // biome-ignore lint/suspicious/noArrayIndexKey: a category is a place on the board
                            key={categoryIndex}
                            className={`clue-selection-category ${isShowingPick && categoryIndex !== pickedCategoryIndex ? "not-picked" : ""}`}
                            role={"group"}
                            aria-label={category.name}
                        >
                            <Text className={"clue-selection-category-name"}>{category.name}</Text>
                            <Flex className={"clue-selection-values"}>
                                {category.clues.map((clue: TriviaClue, clueIndex: number) => getClueValue(clue, categoryIndex, clueIndex))}
                            </Flex>
                        </Box>
                    )
            )}

            <PlayerStatus status={getStatus()} variant={"bar"}>
                <PlayerDecisions collapsed />
            </PlayerStatus>
        </Flex>
    );
}
