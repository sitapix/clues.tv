import { type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

import "../../style/components/MenuWindow.css";

const FOCUSABLE_SELECTOR = "a[href], button, input, select, textarea, summary, [tabindex]";

// only the browser knows for sure what can be focused, because some of it might be in a part that isn't open. so go through them until one works
function focusWithin(menu: HTMLElement | null, isBackwards = false) {
    const items = [...(menu?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [])].filter(item => item.tabIndex >= 0);

    for (const item of isBackwards ? items.reverse() : items) {
        item.focus({ preventScroll: !isBackwards });
        if (document.activeElement === item) {
            return;
        }
    }
}

// one of these is on each side of the menu, so that tab goes around in circles instead of ending up behind it
function FocusEdge({ onReach }: { onReach: () => void }) {
    // biome-ignore lint/a11y/noNoninteractiveTabindex lint/a11y/noStaticElementInteractions: nobody ever stays here
    return <div tabIndex={0} onFocus={onReach} />;
}

interface MenuWindowProps {
    label: string;
    className: string;
    isOpen: boolean;
    onClose: () => void;
    // the first thing in the menu, unless there's a better place to start
    initialFocusRef?: RefObject<HTMLElement | null>;
    children: ReactNode;
}

// the browser has dialogs of its own, but those go in front of everything else. if something goes wrong, they'd have to close the menu to find out
function OpenMenuWindow({ label, className, onClose, initialFocusRef, children }: Omit<MenuWindowProps, "isOpen">) {
    const windowRef = useRef<HTMLDivElement>(null);
    const pressedRef = useRef<EventTarget>(null);

    useLayoutEffect(() => {
        const menu = windowRef.current;
        const root = document.getElementById("root");
        const opener = document.activeElement;

        root?.setAttribute("aria-hidden", "true");
        (initialFocusRef?.current ?? menu)?.focus({ preventScroll: true });

        // tabs don't know which one of them is open until they've all been drawn
        const focusFrame = requestAnimationFrame(() => {
            if (document.activeElement === menu) {
                focusWithin(menu);
            }
        });

        return () => {
            cancelAnimationFrame(focusFrame);
            root?.removeAttribute("aria-hidden");

            // whatever's behind the menu can't be focused until it's visible again. by then, something more important might already be, like the answer box
            setTimeout(() => {
                if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
                    opener.focus({ preventScroll: true });
                }
            });
        };
    }, [initialFocusRef]);

    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
        }
    };

    // letting go outside of the menu doesn't count if that's not where they started, like at the end of a slider
    const handleClick = (e: MouseEvent) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && pressedRef.current === e.currentTarget) {
            onClose();
        }
    };

    return createPortal(
        // biome-ignore lint/a11y/noStaticElementInteractions: this is only the space around the menu, and there's a button for closing it too
        <div
            className={"menu-window-space"}
            onMouseDown={e => {
                pressedRef.current = e.target;
            }}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
        >
            <FocusEdge onReach={() => focusWithin(windowRef.current, true)} />
            <div ref={windowRef} role={"dialog"} aria-modal={true} aria-label={label} tabIndex={-1} className={`menu-window ${className}`}>
                {children}
            </div>
            <FocusEdge onReach={() => focusWithin(windowRef.current)} />
        </div>,
        document.body
    );
}

export default function MenuWindow({ isOpen, ...props }: MenuWindowProps) {
    return isOpen && <OpenMenuWindow {...props} />;
}
