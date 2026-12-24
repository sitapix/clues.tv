import { useEffect, useEffectEvent } from "react";

import { BackStack } from "./back-stack";

const backStack = new BackStack(window.history);

window.addEventListener("popstate", () => backStack.handlePop());

// while this is active, the browser's back button (or a swipe from the edge of the screen) does this instead of leaving the site
export function useBackButton(isActive: boolean, onBack: () => void, isBottom: boolean = false) {
    const handleBack = useEffectEvent(onBack);

    useEffect(() => (isActive ? backStack.add(() => handleBack(), isBottom) : undefined), [isActive, isBottom]);
}
