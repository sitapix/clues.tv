import { useEffect, useState } from "react";

// where everyone else needs to go in order to join. "localhost" only means something to this computer, so they need its address on the local network
export function useJoinOrigin() {
    const [joinOrigin, setJoinOrigin] = useState(window.location.origin);

    useEffect(() => {
        if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) {
            return;
        }

        fetch("/api/lan-address")
            .then(response => response.json())
            .then(({ address }) => address && setJoinOrigin(`${window.location.protocol}//${address}:${window.location.port}`))
            .catch(() => {});
    }, []);

    return joinOrigin;
}
