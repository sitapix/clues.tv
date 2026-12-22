
import { Feedback, getDateStamp, ServerSocket, ServerSocketMessage } from "jparty-shared";
import nodemailer from "nodemailer";
import { Socket } from "socket.io";

import { debugLog, LogCategory, LogVerbosity } from "../misc/log";
import { getSession } from "../session/session-utils";

const feedbackEmail = process.env.FEEDBACK_EMAIL;
const feedbackEmailPassword = process.env.FEEDBACK_EMAIL_PASSWORD;

const transporter = (feedbackEmail && feedbackEmailPassword) ? nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: feedbackEmail,
        pass: feedbackEmailPassword
    }
}) : undefined;

const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
const FEEDBACK_COOLDOWN_MS = 30 * 1000;

// timeouts can't be serialized, signatures are huge, and client IDs are private
const SESSION_DUMP_IGNORED_KEYS = ["timeoutInfo", "signatureImageBase64", "signatureCanvasPath", "clientID", "correctClientIDs", "reversalVoterIDs"];

export function handleSubmitFeedback(socket: Socket, feedback: Feedback, callback: (success: boolean) => any) {
    if (!feedback || (typeof feedback.message !== "string") || !feedback.message.trim()) {
        callback(false);
        return;
    }

    if (!transporter) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Feedback isn't set up on this server", true));
        callback(false);
        return;
    }

    const lastFeedbackTimeMs = (socket as any).lastFeedbackTimeMs || 0;
    if ((Date.now() - lastFeedbackTimeMs) < FEEDBACK_COOLDOWN_MS) {
        socket.emit(ServerSocket.Message, new ServerSocketMessage("Please wait a moment before submitting more feedback.", true));
        callback(false);
        return;
    }

    (socket as any).lastFeedbackTimeMs = Date.now();

    const feedbackMessage = feedback.message.slice(0, MAX_FEEDBACK_MESSAGE_LENGTH);

    debugLog(LogCategory.Email, `heard feedback submission. attempting to send it as an email`, LogVerbosity.Normal);
    debugLog(LogCategory.Email, feedbackMessage, LogVerbosity.Verbose);

    const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    let message = `<b>FEEDBACK</b><br><br>${escapeHtml(feedbackMessage).replace(/\n/g, "<br>")}`;

    const session = getSession((socket as any).sessionName);
    if (session) {
        const sessionDump = JSON.stringify(session, (key, value) => SESSION_DUMP_IGNORED_KEYS.includes(key) ? undefined : value);
        message += `<br><br><b>SESSION DUMP</b><br><br>${escapeHtml(sessionDump)}`;
    }

    const mailOptions = {
        from: feedbackEmail,
        to: process.env.FEEDBACK_RECIPIENT || feedbackEmail,
        subject: `Feedback (${getDateStamp()})`,
        html: message
    };

    transporter.sendMail(mailOptions, (error) => {
        if (error) {
            console.error(error);

            // don't make them wait to try again, it wasn't their fault
            (socket as any).lastFeedbackTimeMs = 0;
            socket.emit(ServerSocket.Message, new ServerSocketMessage("Your feedback couldn't be sent. Please try again later", true));
            callback(false);
            return;
        }

        socket.emit(ServerSocket.Message, new ServerSocketMessage(`Your feedback was submitted successfully. Thank you!`));
        debugLog(LogCategory.Email, `feedback was submitted successfully`, LogVerbosity.Normal);
        callback(true);
    });
}
