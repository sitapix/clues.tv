import { useEffect } from "react";

// browsers only allow this over https. anyone who's playing on a local network needs to change their phone's settings instead
export const canKeepScreenAwake = "wakeLock" in navigator;

// a clue can take longer to read than a phone takes to fall asleep
export function useWakeLock(isEnabled: boolean) {
    useEffect(() => {
        if (!isEnabled || !canKeepScreenAwake) {
            return;
        }

        let isMounted = true;
        let wakeLock: WakeLockSentinel | undefined;

        // the browser lets go of it whenever this tab is hidden, so we need to ask for it again every time we come back
        const requestWakeLock = async () => {
            if (document.visibilityState !== "visible") {
                return;
            }

            try {
                const newWakeLock = await navigator.wakeLock.request("screen");

                if (isMounted) {
                    wakeLock = newWakeLock;
                }
                else {
                    newWakeLock.release();
                }
            }
            catch (e) {
                // low power mode doesn't allow it. there's nothing that we can do about that
            }
        }

        requestWakeLock();
        document.addEventListener("visibilitychange", requestWakeLock);

        return () => {
            isMounted = false;
            document.removeEventListener("visibilitychange", requestWakeLock);
            wakeLock?.release();
        }
    }, [isEnabled]);
}
