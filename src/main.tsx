import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initOverlayScrollbars } from "./lib/overlayScrollbars";
import "./index.css";

initOverlayScrollbars();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
