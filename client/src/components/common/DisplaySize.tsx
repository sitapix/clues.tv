import { useState } from "react";
import { PiMinusBold, PiPlusBold } from "react-icons/pi";

import { SettingSlider } from "../host/HostControls";
import { MAX_UI_SCALE, MIN_UI_SCALE, UI_SCALE_STEP } from "../../misc/saved-ui-scale";
import { getUIScale, updateUIScale } from "../../misc/ui-scale";

export default function DisplaySize() {
    const [scale, setScale] = useState(getUIScale);

    // resizing moves the slider itself, so a drag only takes effect when they let go
    const apply = (value: number) => {
        setScale(value);
        updateUIScale(value);
    };

    return (
        <SettingSlider
            label={"Text and menus"}
            value={scale}
            displayValue={`${scale}%`}
            min={MIN_UI_SCALE}
            max={MAX_UI_SCALE}
            step={UI_SCALE_STEP}
            onChange={setScale}
            onChangeEnd={apply}
            button={
                <button
                    type={"button"}
                    className={"size-step"}
                    aria-label={"Smaller text"}
                    disabled={scale <= MIN_UI_SCALE}
                    onClick={() => apply(Math.max(MIN_UI_SCALE, scale - UI_SCALE_STEP))}
                >
                    <PiMinusBold aria-hidden />
                </button>
            }
            endButton={
                <button
                    type={"button"}
                    className={"size-step"}
                    aria-label={"Larger text"}
                    disabled={scale >= MAX_UI_SCALE}
                    onClick={() => apply(Math.min(MAX_UI_SCALE, scale + UI_SCALE_STEP))}
                >
                    <PiPlusBold aria-hidden />
                </button>
            }
        />
    );
}
