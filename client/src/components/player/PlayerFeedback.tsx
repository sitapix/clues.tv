import { Button, Link, Text, Textarea } from "@chakra-ui/react";

import { useFeedback } from "../common/MenuPanel_Feedback";
import { KNOWN_ISSUES_LINK } from "../../misc/ui-constants";

export default function PlayerFeedback() {
    const { feedbackMessage, setFeedbackMessage, isLoading, emitSubmitFeedback } = useFeedback();

    return (
        <>
            <Text className={"setting-name"}>Found a bug? Have an idea?</Text>
            <Textarea aria-label={"Your feedback"} maxLength={2000} value={feedbackMessage} onChange={(e) => setFeedbackMessage(e.target.value)}
                marginTop={"0.6em"} minHeight={"8em"} resize={"none"} />
            <Button onClick={emitSubmitFeedback} isDisabled={!feedbackMessage.trim()} isLoading={isLoading} className={"primary-button"} size={"lg"} marginTop={"0.75em"}>Send</Button>
            <Link href={KNOWN_ISSUES_LINK} isExternal className={"muted-text"} textDecoration={"underline"} padding={"0.75em"} marginTop={"0.5em"}>See known issues</Link>
        </>
    );
}
