import "./misc/fake-storage";
import "./misc/qa-dashboard";

import React from "react";
import ReactDOM from "react-dom/client";

import Background from "./components/common/Background";
import ErrorBoundary from "./components/common/ErrorBoundary";
import Layout from "./components/common/Layout";
import StyleProvider from "./components/common/StyleProvider";
import { applyUIScale } from "./misc/ui-scale";

import "@fontsource/anton/400.css";
import "@fontsource/covered-by-your-grace/400.css";
import "@fontsource/gochi-hand/400.css";
import "@fontsource/just-another-hand/400.css";
import "@fontsource/oswald/700.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/protest-strike/400.css";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/archivo/wght-italic.css";
import "@fontsource-variable/merriweather/wght.css";
import "./style/tokens.css";
import "./style/anim.css";
import "./style/font.css";
import "./style/index.css";
import "./style/high-contrast.css";

applyUIScale();

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

root.render(
    <React.StrictMode>
        <StyleProvider>
            <Background />
            <ErrorBoundary>
                <Layout />
            </ErrorBoundary>
        </StyleProvider>
    </React.StrictMode>
);
