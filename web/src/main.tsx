import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { queryClient } from "./lib/queryClient";
import { hasStoredSession } from "./lib/supabaseClient";
import "./styles.css";

const container = document.getElementById("root")!;
const tree = (
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);

// Only "/" ships prerendered HTML. Hydrate it for signed-out visitors (the
// first render matches it exactly). A signed-in visitor is about to be
// redirected, so render from scratch instead of hydrating a page they
// won't see.
if (container.firstElementChild && window.location.pathname === "/" && !hasStoredSession()) {
  hydrateRoot(container, tree);
} else {
  container.textContent = "";
  createRoot(container).render(tree);
}

// Register the service worker so the app satisfies PWA installability
// criteria (Add to Home Screen / standalone window). The worker itself is
// intentionally minimal, no offline caching, so registration failures are
// swallowed and never affect the app.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Ignore registration failures, the app works fine without it.
    });
  });
}
