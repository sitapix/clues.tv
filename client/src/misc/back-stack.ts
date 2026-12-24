// the back button normally leaves the site, because everything we show is on the same page. so while there's something to go back from, there's a
// spare entry in the browser's history. going back only uses up the spare one, and then it's up to us to decide what that means

const SPARE_ENTRY_STATE = { isSpareEntry: true };

// only what we need from window.history
interface BrowserHistory {
    readonly state: { isSpareEntry?: boolean } | null;
    pushState: (state: object, unused: string) => void;
    back: () => void;
}

interface BackLayer {
    onBack: () => void;
    // stays underneath everything else, no matter when it was added
    isBottom: boolean;
}

export class BackStack {
    private layers: BackLayer[] = [];

    constructor(private history: BrowserHistory) {}

    // returns a function that removes it. that leaves the spare entry behind, but it's only used up by the next layer, or skipped (see handlePop)
    add(onBack: () => void, isBottom: boolean = false) {
        const layer: BackLayer = { onBack, isBottom };

        if (isBottom) {
            this.layers.unshift(layer);
        } else {
            this.layers.push(layer);
        }

        this.addSpareEntry();

        return () => {
            this.layers = this.layers.filter(otherLayer => otherLayer !== layer);
        };
    }

    // call this whenever the browser went back (or forward) to another entry of this page
    handlePop() {
        // they went forward, and there's nothing there
        if (this.isOnSpareEntry) {
            return;
        }

        const layer = this.layers.at(-1);

        if (!layer) {
            // there was nothing to go back from, so this was supposed to leave
            this.history.back();
            return;
        }

        this.addSpareEntry();
        layer.onBack();
    }

    private get isOnSpareEntry() {
        return !!this.history.state?.isSpareEntry;
    }

    // it's still there after reloading the page
    private addSpareEntry() {
        if (!this.isOnSpareEntry) {
            this.history.pushState(SPARE_ENTRY_STATE, "");
        }
    }
}
