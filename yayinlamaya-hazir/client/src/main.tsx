import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/sora";
import "@fontsource-variable/plus-jakarta-sans";
import "./index.css";
import { App } from "./App.tsx";

createRoot(document.getElementById("root")!).render(<BrowserRouter><App /></BrowserRouter>);
