import { Suspense, lazy, type ComponentType } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { hasStoredSession, isSupabaseConfigured } from "./lib/supabaseClient";
import { AuthProvider, useAuth } from "./lib/useAuth";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { InstallPrompt } from "./components/InstallPrompt";
import { LoginPage } from "./pages/LoginPage";
import { LandingPage } from "./pages/LandingPage";

// The landing and sign-in pages load up front. Everything behind sign-in is
// split into its own chunks, so a first-time visitor on mobile data doesn't
// download the whole webmail app just to read the marketing page.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const InboxPage = page(() => import("./pages/InboxPage"), "InboxPage");
const ThreadPage = page(() => import("./pages/ThreadPage"), "ThreadPage");
const SettingsPage = page(() => import("./pages/SettingsPage"), "SettingsPage");
const AdminPage = page(() => import("./pages/AdminPage"), "AdminPage");
const AdminProvisionPage = page(() => import("./pages/AdminProvisionPage"), "AdminProvisionPage");
const AdminOnboardDomainPage = page(() => import("./pages/AdminOnboardDomainPage"), "AdminOnboardDomainPage");
const AdminResendAccountsPage = page(() => import("./pages/AdminResendAccountsPage"), "AdminResendAccountsPage");
const AdminAdminsPage = page(() => import("./pages/AdminAdminsPage"), "AdminAdminsPage");
import { MissingConfigScreen } from "./pages/MissingConfigScreen";

// "/" is the marketing page for signed-out visitors. Signed-in users land
// where their account belongs instead. A plain mailbox user goes to their inbox; an
// admin-only account (no mailboxes row of their own - admins are
// cross-client, not tied to one inbox) goes to the admin view instead,
// since sending them to /inbox would just hang waiting for a mailbox that
// will never load.
function RootRedirect() {
  const { loading, session, mailbox, isAdmin } = useAuth();
  // "/" is prerendered as the landing page (see scripts/prerender.mjs). A
  // visitor with no saved session keeps seeing it while auth loads, which
  // is also what lets React hydrate that HTML instead of replacing it.
  if (loading) return hasStoredSession() ? <div className="centered">Loading…</div> : <LandingPage />;
  if (!session) return <LandingPage />;
  if (mailbox) return <Navigate to="/inbox" replace />;
  if (isAdmin) return <Navigate to="/admin" replace />;
  return <Navigate to="/inbox" replace />;
}

export function App() {
  if (!isSupabaseConfigured) {
    return <MissingConfigScreen />;
  }

  return (
    <AuthProvider>
      <InstallPrompt />
      <Suspense fallback={<div className="centered">Loading…</div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/inbox/:threadId" element={<ThreadPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route element={<ProtectedRoute requireAdmin />}>
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/provision" element={<AdminProvisionPage />} />
          <Route path="/admin/domains/new" element={<AdminOnboardDomainPage />} />
          <Route path="/admin/resend" element={<AdminResendAccountsPage />} />
          <Route path="/admin/admins" element={<AdminAdminsPage />} />
          <Route path="/admin/mailbox/:mailboxId/inbox" element={<InboxPage />} />
          <Route path="/admin/mailbox/:mailboxId/inbox/:threadId" element={<ThreadPage />} />
        </Route>

        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </AuthProvider>
  );
}
