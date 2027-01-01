import {
    type AudioType,
    HostServerSocket,
    PauseReason,
    type ServerEventArgs,
    ServerSocket,
    SessionAnnouncement,
    SessionTimeoutType,
    type SocketID,
    VoiceLineType
} from "clues-shared";

import { ActionWindow } from "./action-window.js";
import type { Broadcast } from "./broadcast.js";
import type { VoiceLineSubject } from "./host-reactions.js";
import { getRemainingDurationMs, getTimerDurationMs, VOICE_TIMER_TYPES } from "./pacing.js";
import { SessionTimers } from "./session-timers.js";
import type { Session } from "./session.js";
import { chooseVoiceLine } from "./voice-lines.js";
import { shouldStreamVoiceAudio } from "../misc/voice-streaming.js";

// in CSS this animation takes 1 second. we give it a generous amount of padding to account for network latency/rendering time/etc.
const POSITION_CHANGE_ANIMATION_DURATION_MS = 2000;

const MAX_VOICE_DURATION_MS = 60 * 1000;

// if the host was only gone for a moment, they've already heard most of the current voice line. otherwise it's worth repeating
const MIN_PAUSE_DURATION_TO_REPEAT_VOICE_MS = 3000;

// runs the show: timers, sounds, voice lines, and announcements. it does what it's told, and has no idea what's going on in the game.
//
// anything that takes time returns a promise, so a game can be written in the order that it happens. sometimes a game gets interrupted: someone
// skips ahead, something goes wrong, or everyone leaves. that's the end of the current scene, and whatever was waiting for something never continues.
//
// a game can also be paused. everything stops exactly where it is, and nothing that was waiting continues until the game is back
export class Stage {
    private timers = new SessionTimers();
    private scene = 0;

    // timers that don't have anything to do with the state of the game
    private delays = new Set<NodeJS.Timeout>();
    private closed = false;

    // does whoever is waiting for this clue want to get going before the host is done with it?
    private leavesClueEarly = false;
    // undefined unless the host is still going to be talking by then
    private clueEndTimeMs: number | undefined;

    // is this decision a miss that someone else can still answer?
    private reopensBuzzers = false;
    private areBuzzersAnnounced = false;

    // whatever finished waiting while the game was paused
    private resumeCallbacks: (() => void)[] = [];

    constructor(
        private session: Session,
        private broadcast: Broadcast,
        private handleError: (error: unknown, clientID?: SocketID) => void
    ) {}

    get isClosed() {
        return this.closed;
    }

    // nothing happens on this stage after this
    close() {
        this.closed = true;
        this.endScene();
        this.delays.forEach(delay => clearTimeout(delay));
        this.delays.clear();
    }

    // stop whatever is going on right now, no matter what it is
    clear() {
        this.endScene();
        this.session.currentAnnouncement = undefined;

        this.broadcast.toEveryone(ServerSocket.StopTimeout);
        this.broadcast.toEveryone(HostServerSocket.HideAnnouncement, true);
    }

    private endScene() {
        this.scene++;
        this.leavesClueEarly = false;
        this.reopensBuzzers = false;
        this.areBuzzersAnnounced = false;
        this.timers.stopAll();
    }

    // anything that nobody's waiting for needs to go through here. an error that nobody catches takes down the whole server, along with every
    // other game that's being played on it
    run<T>(callback: () => T, clientID?: SocketID): T | undefined {
        try {
            const result = callback();

            if (result instanceof Promise) {
                result.catch(e => this.handleError(e, clientID));
            }

            return result;
        } catch (e) {
            this.handleError(e, clientID);
            return undefined;
        }
    }

    // ==================
    // waiting
    // ==================

    // wait for something that we don't have a timer for. an interrupted scene doesn't care how it turned out, even if it failed
    async until<T>(promise: Promise<T>) {
        const { scene } = this;

        try {
            return await promise;
        } finally {
            // nobody would see what happens next
            while (this.session.isPaused) {
                await new Promise<void>(resolve => this.resumeCallbacks.push(resolve));
            }

            if (this.closed || scene !== this.scene) {
                await new Promise(() => {});
            }
        }
    }

    // wait for a timer to run out, or for someone to finish it early
    async wait(type: SessionTimeoutType, durationMs: number = getTimerDurationMs(this.session, type)) {
        await this.until(
            new Promise<void>(resolve => {
                if (!this.closed) {
                    this.timers.start(type, durationMs, resolve);
                    this.broadcastWindow(type);
                }
            })
        );
    }

    async sleep(durationMs: number) {
        await this.until(new Promise<void>(resolve => this.delay(durationMs, resolve)));
    }

    // returns when the host will be done, if there's still some time left until then. otherwise, they already are
    async waitForBuzzableClue() {
        this.leavesClueEarly = true;
        this.clueEndTimeMs = undefined;

        await this.wait(SessionTimeoutType.ReadingClue);

        this.leavesClueEarly = false;
        return this.clueEndTimeMs;
    }

    // someone was wrong, and everyone else is about to get another chance. they can hear about it while they're still looking at what happened
    async waitForMiss() {
        this.reopensBuzzers = true;
        await this.wait(SessionTimeoutType.ReadingClueDecision);
        this.reopensBuzzers = false;
    }

    private announceBuzzers(openTimeMs: number) {
        this.session.scheduleBuzzWindow(openTimeMs);
        this.areBuzzersAnnounced = true;
        this.broadcastWindow(SessionTimeoutType.BuzzWindow);
    }

    // returns whether everyone already knows when the buzzers open
    takeAnnouncedBuzzers() {
        const { areBuzzersAnnounced } = this;
        this.areBuzzersAnnounced = false;
        return areBuzzersAnnounced;
    }

    // it turns out that nobody gets another chance
    withdrawBuzzers() {
        if (this.takeAnnouncedBuzzers()) {
            this.broadcast.toEveryone(ServerSocket.StopTimeout);
        }
    }

    restartTimer(type: SessionTimeoutType, durationMs: number) {
        if (type === SessionTimeoutType.ReadingClue) {
            this.clueEndTimeMs = undefined;
        }

        this.timers.restart(type, durationMs);
        this.broadcastWindow(type);
    }

    // stop waiting for this timer, and carry on as if it ran out
    finishTimer(type: SessionTimeoutType) {
        this.timers.finish(type);
    }

    // whatever was waiting for this timer never continues
    cancelTimer(type: SessionTimeoutType) {
        this.timers.stop(type);
    }

    isTimerRunning(type: SessionTimeoutType) {
        return this.timers.isRunning(type);
    }

    // these are the only timers that clients need to know about
    private broadcastWindow(type: SessionTimeoutType, clientID?: SocketID) {
        const isWindow = type === SessionTimeoutType.BuzzWindow || type === SessionTimeoutType.ResponseWindow;

        const isAnnounced = type === SessionTimeoutType.BuzzWindow && this.areBuzzersAnnounced;

        // everyone gets an update once the clock is running again
        if (!isWindow || !(isAnnounced || this.timers.isRunning(type)) || this.session.isPaused) {
            return;
        }

        const { actionWindow } = this.session;
        const { openTimeMs, closeTimeMs } = actionWindow.times;
        const args: ServerEventArgs<typeof ServerSocket.StartTimeout> = [type, openTimeMs, closeTimeMs, actionWindow.id];

        if (clientID) {
            this.broadcast.toClient(clientID, ServerSocket.StartTimeout, ...args);
        } else {
            this.broadcast.toEveryone(ServerSocket.StartTimeout, ...args);
            this.broadcast.onUpdate?.();
        }
    }

    // for a client that just got here
    sendWindowsTo(clientID: SocketID) {
        this.sendWindows(clientID);
    }

    private sendWindows(clientID?: SocketID) {
        const types = this.areBuzzersAnnounced ? [...this.timers.types, SessionTimeoutType.BuzzWindow] : this.timers.types;
        types.forEach(type => this.broadcastWindow(type, clientID));
    }

    // finish whatever we're waiting for right now
    skipTimer() {
        const isTossup = this.isTimerRunning(SessionTimeoutType.TossupWindow);

        // a nudge isn't holding anything up
        const types = isTossup ? [SessionTimeoutType.TossupWindow] : this.timers.types.filter(type => type !== SessionTimeoutType.ClueSelectionNudge);

        types.forEach(type => this.restartTimer(type, 0));
    }

    private delay(durationMs: number, callback: () => unknown) {
        if (this.closed) {
            return;
        }

        const delay = setTimeout(() => {
            this.delays.delete(delay);
            this.run(callback);
        }, durationMs);

        this.delays.add(delay);
    }

    // ==================
    // pausing
    // ==================
    pause(reason: PauseReason) {
        const { session, broadcast } = this;

        session.pauseReasons.add(reason);
        this.timers.pause();

        // clients need to know why the clock stopped before it does, otherwise they'd think that time ran out
        broadcast.toEveryone(ServerSocket.UpdatePaused, session.pauseReason);
        broadcast.toEveryone(ServerSocket.StopTimeout);
    }

    // the game only continues once there's no reason left to be paused
    resume(reason: PauseReason) {
        const { session, broadcast, timers } = this;

        session.pauseReasons.delete(reason);
        broadcast.toEveryone(ServerSocket.UpdatePaused, session.pauseReason);

        if (session.isPaused) {
            return;
        }

        const pauseDurationMs = timers.resume();
        session.actionWindow.postpone(pauseDurationMs);

        if (this.clueEndTimeMs !== undefined) {
            this.clueEndTimeMs += pauseDurationMs;
        }

        this.sendWindows();

        const didHostMissVoiceLine = session.currentVoiceLineHeld || reason === PauseReason.Manual || pauseDurationMs >= MIN_PAUSE_DURATION_TO_REPEAT_VOICE_MS;
        if (didHostMissVoiceLine && !session.currentVoiceLineFinished) {
            this.repeatVoiceLine();
        }

        this.resumeCallbacks.splice(0).forEach(callback => callback());
    }

    // no matter why it was paused
    stopPausing() {
        [...this.session.pauseReasons].forEach(reason => this.resume(reason));
    }

    // start the current voice line over, along with whatever was waiting for it to finish
    private repeatVoiceLine() {
        const types = this.timers.types.filter(type => VOICE_TIMER_TYPES.includes(type));

        if (types.length) {
            types.forEach(type => this.restartTimer(type, getTimerDurationMs(this.session, type)));
            this.sayCurrentVoiceLine();
        }
    }

    // ==================
    // sounds, voice lines, and announcements
    // ==================
    playAudio(audioType: AudioType) {
        this.broadcast.toHosts(HostServerSocket.PlayAudio, audioType);
    }

    playVoiceLine(type: VoiceLineType, delayMs: number = 0, subject?: VoiceLineSubject) {
        const { session } = this;

        const voiceLine = chooseVoiceLine(session, type, subject);
        if (!voiceLine) {
            return;
        }

        session.setCurrentVoiceLine(voiceLine);

        // a delay gives whatever sound is currently playing some room to breathe before the host starts talking over it
        if (delayMs > 0) {
            this.delay(delayMs, () => {
                if (session.currentVoiceLine === voiceLine) {
                    this.sayCurrentVoiceLine();
                }
            });
        } else {
            this.sayCurrentVoiceLine();
        }
    }

    private sayCurrentVoiceLine() {
        const { session, broadcast } = this;

        // if we're paused, this will have to wait until the game is back
        session.currentVoiceLineHeld = session.isPaused;

        if (!session.isPaused) {
            broadcast.toHosts(
                HostServerSocket.PlayVoice,
                session.voiceType,
                session.currentVoiceLine,
                shouldStreamVoiceAudio(session.voiceType),
                session.voiceSpeed
            );
        }
    }

    // the host's browser is the only one who knows how long a voice line really takes
    updateVoiceDuration(voiceLine: string, durationMs: number) {
        const { session, timers } = this;

        // a voice line that gets cut off by a pause isn't really finished
        if (voiceLine !== session.currentVoiceLine || !Number.isFinite(durationMs) || session.isPaused) {
            return;
        }

        durationMs = Math.min(Math.max(durationMs, 0), MAX_VOICE_DURATION_MS);

        if (!durationMs) {
            session.currentVoiceLineFinished = true;
        }

        for (const type of timers.types) {
            const remainingMs = getRemainingDurationMs(session, type, timers.getElapsedMs(type), durationMs);
            if (remainingMs === undefined) {
                continue;
            }

            const isReadingClue = type === SessionTimeoutType.ReadingClue;
            const isRevealingMiss = type === SessionTimeoutType.ReadingClueDecision && this.reopensBuzzers;

            // everyone already knows when this is over
            if (isRevealingMiss && this.areBuzzersAnnounced) {
                continue;
            }

            if (isReadingClue && this.leavesClueEarly && remainingMs >= ActionWindow.MIN_KNOWN_OPEN_LEAD_MS) {
                this.restartTimer(type, Math.max(remainingMs - ActionWindow.KNOWN_OPEN_LEAD_MS, 0));
                this.clueEndTimeMs = Date.now() + remainingMs;
            } else if (isRevealingMiss && remainingMs >= ActionWindow.MIN_KNOWN_OPEN_LEAD_MS) {
                this.restartTimer(type, remainingMs);
                this.announceBuzzers(Date.now() + remainingMs + ActionWindow.MIN_OPEN_DELAY_MS);
            } else {
                this.restartTimer(type, remainingMs);
            }
        }
    }

    async announce(announcement: SessionAnnouncement, voiceDelayMs: number = 0) {
        const { session, broadcast } = this;

        session.currentAnnouncement = announcement;
        this.playVoiceLine(VoiceLineType.Announcement, voiceDelayMs);

        broadcast.toEveryone(HostServerSocket.ShowAnnouncement, announcement, session.currentVoiceLine);

        await this.wait(SessionTimeoutType.Announcement);

        broadcast.toEveryone(HostServerSocket.HideAnnouncement, announcement === SessionAnnouncement.GameOver /* forceHide */);
        session.currentAnnouncement = undefined;
    }

    // for each player, a CSS variable based on that player's positionChange property is set to define their animation distance
    // after the animation is complete, we need to reset that positionChange property so the animation doesn't kick off everytime the scoreboard renders
    animatePositionChanges() {
        this.broadcast.state();

        this.delay(POSITION_CHANGE_ANIMATION_DURATION_MS, () => {
            this.session.updatePlayerPositionChanges([]);
            this.broadcast.state();
        });
    }
}
