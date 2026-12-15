import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../lib/useAuth";
import { Logo } from "../components/Logo";
import "./auth.css";

// Single-step (email + password together), unlike Gmail/Outlook's
// email-then-password split - that split exists so they can branch into
// SSO/passkey options after the email step, which doesn't apply here.
// There's also no "Forgot password?" link: mailboxes are admin-provisioned
// with no self-serve reset flow, so a note pointing at the admin is the
// honest version of that affordance instead of a dead-end link.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = { email?: string; password?: string };

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email) errors.email = "Enter your email address.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Enter the full address, like you@yourbusiness.co.ke.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}

// Supabase's messages are written for developers ("Invalid login
// credentials", "Failed to fetch"). Translate the ones people actually hit.
function friendlyError(message: string, status?: number): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "That email and password don't match. Check for typos, or ask your administrator to reset your password.";
  }
  if (status === 429 || m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  if (m.includes("fetch") || m.includes("network")) {
    return "We couldn't reach Threadly. Check your internet connection and try again.";
  }
  return message;
}

export function LoginPage() {
  const { session, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (!loading && session) return <Navigate to="/inbox" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    const errors = validate(trimmed, password);
    setFieldErrors(errors);
    setError(null);
    if (errors.email) return emailRef.current?.focus();
    if (errors.password) return passwordRef.current?.focus();

    setSubmitting(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: trimmed, password });
    setSubmitting(false);
    if (signInError) {
      setError(friendlyError(signInError.message, signInError.status));
      passwordRef.current?.select();
    }
  }

  function trackCapsLock(e: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(e.getModifierState("CapsLock"));
  }

  return (
    <div className="auth">
      <header className="auth-top">
        <Link to="/" className="auth-back">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to home
        </Link>
      </header>

      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="auth-logo" aria-label="Threadly home">
            <Logo />
          </Link>
          <h1 className="auth-title">Sign in to your inbox</h1>
          <p className="auth-sub">Use the email address and password your administrator gave you.</p>

          {error && (
            <div className="auth-alert" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="login-email">Email address</label>
              <input
                ref={emailRef}
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                placeholder="you@yourbusiness.co.ke"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((f) => ({ ...f, email: undefined }));
                }}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
              />
              {fieldErrors.email && (
                <p id="login-email-error" className="auth-field-error">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="login-password">Password</label>
              <div className="auth-password">
                <input
                  ref={passwordRef}
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined }));
                  }}
                  onKeyDown={trackCapsLock}
                  onKeyUp={trackCapsLock}
                  onBlur={() => setCapsLock(false)}
                  aria-invalid={fieldErrors.password ? true : undefined}
                  aria-describedby={
                    [fieldErrors.password && "login-password-error", capsLock && "login-caps"]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                />
                <button
                  type="button"
                  className="auth-reveal"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-password-error" className="auth-field-error">
                  {fieldErrors.password}
                </p>
              )}
              {capsLock && (
                <p id="login-caps" className="auth-field-hint">
                  Caps Lock is on.
                </p>
              )}
            </div>

            <button type="submit" className="auth-submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="auth-note">
            Forgot your password? Your administrator can reset it for you.
          </p>
        </div>

        <p className="auth-aside">
          New to Threadly? <a href="/#pricing">See plans and pricing</a>
        </p>
      </main>
    </div>
  );
}
