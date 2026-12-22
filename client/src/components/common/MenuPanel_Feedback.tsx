import { Button, Link, Text, Textarea } from "@chakra-ui/react";
import { ClientSocket, type Feedback, FeedbackType } from "jparty-shared";
import { useState } from "react";

import { socket } from "../../misc/socket";
import { KNOWN_ISSUES_LINK } from "../../misc/ui-constants";

function useFeedback() {
    const [feedbackMessage, setFeedbackMessage] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const emitSubmitFeedback = () => {
        const feedback: Feedback = {
            type: FeedbackType.Suggestion,
            message: feedbackMessage
        };

        setIsLoading(true);

        socket.timeout(15000).emit(ClientSocket.SubmitFeedback, feedback, (error: Error | null, success: boolean) => {
            setIsLoading(false);

            // if it didn't work, let them try again without having to retype it
            if (!error && success) {
                setFeedbackMessage("");
            }
        });
    };

    return { feedbackMessage, setFeedbackMessage, isLoading, emitSubmitFeedback };
}

export default function MenuPanel_Feedback() {
    const { feedbackMessage, setFeedbackMessage, isLoading, emitSubmitFeedback } = useFeedback();

    return (
        <>
            <Text className={"setting-name"}>Found a bug? Have an idea?</Text>
            <Textarea
                aria-label={"Your feedback"}
                maxLength={2000}
                value={feedbackMessage}
                onChange={e => setFeedbackMessage(e.target.value)}
                marginTop={"0.6em"}
                minHeight={"8em"}
                resize={"none"}
            />
            <Button
                onClick={emitSubmitFeedback}
                isDisabled={!feedbackMessage.trim()}
                isLoading={isLoading}
                className={"primary-button"}
                size={"lg"}
                marginTop={"0.75em"}
            >
                Send
            </Button>
            <Link href={KNOWN_ISSUES_LINK} isExternal className={"muted-text"} textDecoration={"underline"} padding={"0.75em"} marginTop={"0.5em"}>
                See known issues
            </Link>
        </>
    );
}
