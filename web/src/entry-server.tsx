// Build-time entry for prerendering "/" (see scripts/prerender.mjs). It
// renders the same tree as main.tsx, with a StaticRouter in place of the
// BrowserRouter, so the HTML matches what the browser hydrates.
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { isSupabaseConfigured } from "./lib/supabaseClient";

export { isSupabaseConfigured };

export function render(url: string): string {
  return renderToString(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={new QueryClient()}>
          <StaticRouter location={url}>
            <App />
          </StaticRouter>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}
