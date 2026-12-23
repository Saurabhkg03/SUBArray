"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  getAuthProviderLabel,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from "@/lib/firebase/auth";
import { authEmailSchema } from "@/lib/validation/subscription";
import { getInitials } from "@/lib/utils";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function formatAuthError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback;
  if (
    message.includes("invalid-credential") ||
    message.includes("wrong-password") ||
    message.includes("user-not-found")
  ) {
    return "Incorrect email or password.";
  }
  if (message.includes("email-already-in-use")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (message.includes("weak-password")) {
    return "Password must be at least 6 characters.";
  }
  if (message.includes("invalid-email")) {
    return "Please enter a valid email address.";
  }
  if (message.includes("popup-closed") || message.includes("cancelled-popup-request")) {
    return "Sign-in window was closed.";
  }
  if (message.includes("too-many-requests")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (message.includes("network-request-failed")) {
    return "Network error. Please check your connection and try again.";
  }
  return message;
}

export default function LoginPage() {
  const router = useRouter();
  const { user, toast } = useApp();

  const isSignedInAccount = Boolean(user && !user.isAnonymous);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleGoogle = async () => {
    setError("");
    setLoading("google");
    try {
      await signInWithGoogle();
      toast("Signed in with Google");
      router.push("/");
    } catch (err) {
      setError(formatAuthError(err, "Google sign-in failed."));
    } finally {
      setLoading(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const parsed = authEmailSchema.safeParse({ email, password, displayName });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Please check your details");
      return;
    }

    setLoading("email");
    try {
      if (mode === "signup") {
        await signUpWithEmail(email, password, displayName);
        toast("Account created");
      } else {
        await signInWithEmail(email, password);
        toast("Welcome back");
      }
      router.push("/");
    } catch (err) {
      setError(formatAuthError(err, "Authentication failed."));
    } finally {
      setLoading(null);
    }
  };

  const handleSignOut = async () => {
    setLoading("signout");
    try {
      await signOutUser();
      toast("Signed out");
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setLoading(null);
    }
  };

  if (isSignedInAccount && user) {
    const name = user.displayName || user.email?.split("@")[0] || "Account";
    return (
      <div className="auth-page">
        <div className="auth-glow auth-glow-emerald" aria-hidden="true" />
        <div className="auth-glow auth-glow-violet" aria-hidden="true" />

        <div className="auth-top-link">
          <Link href="/" className="back-btn">
            <ArrowLeft size={17} /> Back to app
          </Link>
        </div>

        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="auth-brand">
            <img src="/icons/icon-192.svg" alt="Subarray" className="brand-logo-img" />
            <span className="brand-wordmark-wrap">
              <span>subarray</span>
              <span className="brand-pill-dot" aria-hidden="true" />
            </span>
          </div>

          <div className="auth-signed-in-box">
            <div className="avatar lg">{getInitials(name)}</div>
            <div className="account-header-copy">
              <strong>{name}</strong>
              <span>{user.email || getAuthProviderLabel(user)}</span>
            </div>
          </div>

          <p className="auth-sub" style={{ margin: 0 }}>
            You are signed in and your subscriptions are synced.
          </p>

          <Link href="/" className="btn btn-primary btn-block btn-lg">
            Continue to Subarray
          </Link>

          <button
            type="button"
            className="btn btn-outline btn-block btn-lg"
            onClick={handleSignOut}
            disabled={loading !== null}
          >
            {loading === "signout" ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <>
                <LogOut size={16} /> Sign out
              </>
            )}
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-glow auth-glow-emerald" aria-hidden="true" />
      <div className="auth-glow auth-glow-violet" aria-hidden="true" />

      <div className="auth-top-link">
        <Link href="/" className="back-btn">
          <ArrowLeft size={17} /> Back to app
        </Link>
      </div>

      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="auth-header">
          <div className="auth-brand">
            <img
              src="/icons/icon-192.svg"
              alt="Subarray"
              className="brand-logo-img"
            />
            <span className="brand-wordmark-wrap">
              <span>subarray</span>
              <span className="brand-pill-dot" aria-hidden="true" />
            </span>
          </div>

          <h1>{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="auth-sub">
            {mode === "signup"
              ? "Start tracking renewals and syncing across every device."
              : "Sign in to pick up right where you left off."}
          </p>
        </div>

        <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
          {(["signin", "signup"] as const).map((tab) => {
            const active = mode === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                className={`auth-mode-tab ${active ? "active" : ""}`}
                onClick={() => {
                  setMode(tab);
                  setError("");
                }}
              >
                {active && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    className="auth-mode-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  />
                )}
                <span>{tab === "signin" ? "Sign in" : "Sign up"}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="auth-google-btn"
          onClick={handleGoogle}
          disabled={loading !== null}
        >
          {loading === "google" ? (
            <Loader2 size={18} className="spin" />
          ) : (
            <>
              <GoogleIcon />
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className="auth-divider">
          <span>or continue with email</span>
        </div>

        <form className="auth-form" onSubmit={handleEmailSubmit}>
          <AnimatePresence initial={false}>
            {mode === "signup" && (
              <motion.label
                className="form-field auth-field-anim"
                initial={{ opacity: 0, height: 0, marginBottom: -4 }}
                animate={{ opacity: 1, height: "auto", marginBottom: 0 }}
                exit={{ opacity: 0, height: 0, marginBottom: -4 }}
                transition={{ duration: 0.2 }}
              >
                <span>
                  <UserIcon size={13} /> Display name <small>optional</small>
                </span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                />
              </motion.label>
            )}
          </AnimatePresence>

          <label className="form-field">
            <span>
              <Mail size={13} /> Email
            </span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label className="form-field">
            <span>
              <Lock size={13} /> Password
            </span>
            <div className="auth-password-wrap">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          <AnimatePresence>
            {error && (
              <motion.div
                className="auth-error"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="submit"
            className="auth-submit-btn"
            disabled={loading !== null}
          >
            {loading === "email" ? (
              <Loader2 size={18} className="spin" />
            ) : mode === "signup" ? (
              "Create account"
            ) : (
              "Sign in"
            )}
          </button>
        </form>

        <div className="auth-trust">
          <ShieldCheck size={13} />
          <span>Private by design · No bank connections</span>
        </div>
      </motion.div>
    </div>
  );
}
