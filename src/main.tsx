import { createRoot } from "react-dom/client";
import App from "@/app/App";
// Font bundled locally (no Google Fonts request) so the app renders identically offline.
import "@fontsource-variable/dm-sans/opsz.css";
import "@fontsource-variable/dm-sans/opsz-italic.css";
import "@/styles/index.css";

createRoot(document.getElementById("root")!).render(<App />);
