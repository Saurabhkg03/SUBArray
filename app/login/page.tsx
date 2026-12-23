"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2, Lock, Mail, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  ensureAnonymousUser,
  linkAnonymousWithEmail,
  linkAnonymousWithGoogle,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "@/lib/firebase/auth";
import { authEmailSchema } from "@/lib/validation/subscription";

export default function LoginPage() {
  const router = useRouter();
  const { user, subscriptions, toast } = useApp();

  const isLinking = Boolean(user?.isAnonymous);
  const [mode, setMode] = useState<"signin" | "signup">(isLinking ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleGoogle = async () => {
    setError("");
    setLoading("google");
    try {
      if (isLinking) {
        await linkAnonymousWithGoogle();
        toast("Google account linked — all subscriptions kept!");
      } else {
        await signInWithGoogle();
        toast("Signed in with Google");
      }
      router.push("/");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Google sign-in failed";
      setError(
        message.includes("credential-already-in-use")
          ? "That Google account is already registered. Sign out of guest mode first or use a different email."
          : message.includes("popup-closed")
          ? "Sign-in window closed."
          : message
      );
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
      if (isLinking) {
        await linkAnonymousWithEmail(email, password, displayName);
        toast("Account linked — your data is now backed up!");
      } else if (mode === "signup") {
        await signUpWithEmail(email, password, displayName);
        toast("Account created");
      } else {
        await signInWithEmail(email, password);
        toast("Welcome back");
      }
      router.push("/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(
        msg.includes("invalid-credential") || msg.includes("wrong-password")
          ? "Incorrect email or password."
          : msg.includes("email-already-in-use")
          ? "An account with this email already exists."
          : msg
      );
    } finally {
      setLoading(null);
    }
  };

  const handleGuest = async () => {
    setError("");
    setLoading("guest");
    try {
      await ensureAnonymousUser();
      router.push("/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("admin-restricted-operation") || msg.includes("operation-not-allowed")) {
        setError(
          "Anonymous sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method → Anonymous, or sign in with Google/Email above."
        );
      } else {
        setError("Could not start anonymous session.");
      }
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-top-link">
        <Link href="/" className="back-btn">
          <ArrowLeft size={17} /> Back to app
        </Link>
      </div>

      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
      >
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

        <h1>{isLinking ? "Save your space" : mode === "signup" ? "Create account" : "Welcome back"}</h1>
        <p className="auth-sub">
          {isLinking
            ? `Link a permanent account to keep your ${subscriptions.length} subscription${
                subscriptions.length === 1 ? "" : "s"
              } synced across every device.`
            : "Optional account sync — or start instantly as a guest."}
        </p>

        {isLinking && (
          <div className="auth-info-banner">
            <Sparkles size={15} />
            <span>Your existing data stays intact under your account.</span>
          </div>
        )}

        <button
          className="btn btn-primary btn-block btn-lg"
          onClick={handleGoogle}
          disabled={loading !== null}
        >
          {loading === "google" ? (
            <Loader2 size={18} className="spin" />
          ) : (
            <span>{isLinking ? "Link with Google" : "Continue with Google"}</span>
          )}
        </button>

        <div className="auth-divider">
          <span>or with email</span>
        </div>

        {!isLinking && (
          <div className="segmented-pill auth-mode-toggle">
            <button
              type="button"
              className={`segmented-btn ${mode === "signin" ? "active" : ""}`}
              onClick={() => setMode("signin")}
            >
              <span>Sign in</span>
            </button>
            <button
              type="button"
              className={`segmented-btn ${mode === "signup" ? "active" : ""}`}
              onClick={() => setMode("signup")}
            >
              <span>Sign up</span>
            </button>
          </div>
        )}

        <form className="auth-form" onSubmit={handleEmailSubmit}>
          {(mode === "signup" || isLinking) && (
            <label className="form-field">
              <span>
                Display name <small>optional</small>
              </span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
              />
            </label>
          )}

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
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-outline btn-block btn-lg"
            disabled={loading !== null}
          >
            {loading === "email" ? (
              <Loader2 size={18} className="spin" />
            ) : isLinking ? (
              "Link email & password"
            ) : mode === "signup" ? (
              "Create account"
            ) : (
              "Sign in"
            )}
          </button>
        </form>

        {!isLinking && (
          <button className="auth-guest-link" onClick={handleGuest} disabled={loading !== null}>
            Continue as guest without signing in
          </button>
        )}
      </motion.div>
    </div>
  );
}
