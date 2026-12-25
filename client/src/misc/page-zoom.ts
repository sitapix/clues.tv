// safari lets everyone choose how large a website is, and remembers it. that's not the same as pinching, but the viewport's scale includes both of them.
// this is only the part that they chose, where 1 is the normal size
export function getPageZoom() {
    const viewport = window.visualViewport;
    const pageWidth = document.documentElement.clientWidth;
    return viewport && pageWidth ? (viewport.scale * viewport.width) / pageWidth : 1;
}

// they pinched, so they decide what to look at
export function isZoomedIn() {
    const viewport = window.visualViewport;
    return !!viewport && viewport.scale / getPageZoom() > 1.01;
}
