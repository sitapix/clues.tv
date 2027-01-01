import { Box, Flex, Text } from "@chakra-ui/react";
import { PlayerSocket, PlayerState, ServerSocket, SessionState, type TriviaCategory, type TriviaClue } from "clues-shared";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import PlayerDecisions from "./PlayerDecisions";
import PlayerStatus, { type PlayerStatusInfo } from "./PlayerStatus";
import RulingVote from "./RulingVote";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { getTileKey, getTileProps, useClueOrigins } from "../../misc/clue-origin";
import { socket } from "../../misc/socket";
import { onServerEvent } from "../../session/server-events";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerClueSelection.css";

// any more than this, and the amounts would run into each other on a small phone. only a custom game has that many
const MAX_CLUES_PER_ROW = 6;

// the entire board fits on a phone, so any clue is only one tap away. without a big screen, it's also here while someone else is picking
export default function PlayerClueSelection() {
    const { sessionPlayers, sessionState, ownPlayerID, triviaRound, categoryIndex: pickedCategoryIndex, clueIndex: pickedClueIndex } = useSession();
    const { isShowingPick: isPickOnScreen, isBoardOpen, getOpenVote } = useClueView();

    // the clue is already up by the time this is on its way out. don't let go of the pick for that last moment
    const isShowingPick = isPickOnScreen || !isBoardOpen;

    const isPicking =
        !isShowingPick && sessionState === SessionState.PromptClueSelection && sessionPlayers[ownPlayerID]?.state === PlayerState.PromptClueSelection;

    const boardRef = useRef<HTMLDivElement>(null);
    useClueOrigins(boardRef);

    // it takes a moment for everyone else to find out, but we already know which one we tapped
    const [tappedTile, setTappedTile] = useState("");

    if (tappedTile && !isPicking) {
        setTappedTile("");
    }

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

    // the next clue waits for it, and otherwise it'd look like their tap didn't do anything
    const isVoteOpen = Object.values(sessionPlayers).some(({ clueDecisionInfo: info }) => info && !info.isReversal && info.reversalVoterIDs.length > 0);

    // whoever's picking still has to see that it's their turn, so this only gets the line under it
    const openVoteID = getOpenVote(ownPlayerID);
    const votedPlayer = openVoteID ? sessionPlayers[openVoteID] : undefined;
    const voteDetail =
        votedPlayer && `${openVoteID === ownPlayerID ? "You" : formatPlayerName(votedPlayer.name)} said "${votedPlayer.clueDecisionInfo?.response}"`;

    const getStatus = (): PlayerStatusInfo => {
        // we hear about everyone's state right before our own prompt
        if (isPicking || (!isShowingPick && currentPickerID === ownPlayerID)) {
            if (tappedTile && isVoteOpen) {
                return { title: "Good pick!", detail: voteDetail ?? "It's up next, after the vote", tone: "yours" };
            }

            return { title: "Your pick!", detail: voteDetail ?? (wasNudged ? "Everyone's waiting for you" : "Tap an amount"), tone: "yours" };
        }

        if (!isShowingPick) {
            return { title: currentPickerID ? `${pickerName} is picking` : "Picking the next clue", detail: voteDetail };
        }

        // the board already says which one it was. we wouldn't know who picked it if we only just got here
        return { title: pickerName ? `${pickerName} picked` : "Get ready" };
    };

    const getClueValue = (clue: TriviaClue, categoryIndex: number, clueIndex: number) => {
        const isPicked = isShowingPick
            ? categoryIndex === pickedCategoryIndex && clueIndex === pickedClueIndex
            : tappedTile === getTileKey(categoryIndex, clueIndex);
        const isPlayed = clue.completed && !isPicked;
        const className = `clue-value-button score-text ${isPlayed ? "played" : ""} ${isPicked ? "picked" : ""}`;
        const value = !isPlayed && <span className={isPicked ? "" : "gold-text"}>{formatDollarValueString(clue.value)}</span>;

        // these aren't ours to pick, so they shouldn't act like buttons
        if (!isPicking) {
            return (
                <div key={clueIndex} className={className} {...getTileProps(categoryIndex, clueIndex)}>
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
                onClick={() => {
                    setTappedTile(getTileKey(categoryIndex, clueIndex));
                    socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex);
                }}
                {...getTileProps(categoryIndex, clueIndex)}
                aria-label={clue.completed ? "Already played" : formatDollarValueString(clue.value)}
            >
                {value}
            </button>
        );
    };

    return (
        <Flex ref={boardRef} className={`clue-selection ${isPicking ? "" : "watching"}`}>
            {triviaRound?.categories.map(
                (category: TriviaCategory, categoryIndex: number) =>
                    // picking the last clue of a category shouldn't make it disappear before anyone sees which one it was
                    (!category.completed || (isShowingPick && categoryIndex === pickedCategoryIndex)) && (
                        <Box
                            // biome-ignore lint/suspicious/noArrayIndexKey: a category is a place on the board
                            key={categoryIndex}
                            className={`clue-selection-category ${isShowingPick && categoryIndex !== pickedCategoryIndex ? "not-picked" : ""} ${category.clues.length > MAX_CLUES_PER_ROW ? "two-rows" : ""}`}
                            style={{ "--clues-per-row": Math.ceil(category.clues.length / 2) } as CSSProperties}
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
                {openVoteID ? <RulingVote playerID={openVoteID} showName showVotes isAsked /> : <PlayerDecisions collapsed />}
            </PlayerStatus>
        </Flex>
    );
}
