import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, Minus, ShieldCheck, Square, UserCheck, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button, Input } from "@/components/ui/Primitives";

const AUTH_PROFILE_KEY = "cauldron_auth_profile_v1";
const AUTH_SESSION_KEY = "cauldron_auth_session_v1";
export const AUTH_LOCK_EVENT = "cauldron:lock";

interface StoredAuthProfile {
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface AuthSession {
  authenticated: boolean;
  name: string;
  email: string;
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function loadProfile(): StoredAuthProfile | null {
  try {
    const raw = localStorage.getItem(AUTH_PROFILE_KEY);
    return raw ? (JSON.parse(raw) as StoredAuthProfile) : null;
  } catch {
    return null;
  }
}

function loadSession(profile: StoredAuthProfile | null): AuthSession | null {
  if (!profile) return null;
  try {
    const raw =
      sessionStorage.getItem(AUTH_SESSION_KEY) ?? localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed.authenticated && parsed.email === profile.email) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function lockCauldronSession() {
  try {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(AUTH_LOCK_EVENT));
}

export function getActiveAuthUser(): { name: string; email: string } | null {
  const profile = loadProfile();
  const session = loadSession(profile);
  return session ? { name: session.name, email: session.email } : null;
}

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<StoredAuthProfile | null>(() => loadProfile());
  const [session, setSession] = useState<AuthSession | null>(() => loadSession(loadProfile()));

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const onLock = () => {
      setSession(null);
      setPassword("");
      setError("");
      setConfirmReset(false);
    };
    window.addEventListener(AUTH_LOCK_EVENT, onLock);
    return () => window.removeEventListener(AUTH_LOCK_EVENT, onLock);
  }, []);

  const handleWinAction = async (action: "minimize" | "maximize" | "close") => {
    try {
      const win = getCurrentWindow();
      if (action === "minimize") await win.minimize();
      else if (action === "maximize") await win.toggleMaximize();
      else await win.close();
    } catch {
      // Ignore outside Tauri
    }
  };

  if (session?.authenticated) {
    return <>{children}</>;
  }

  const persistSession = (nextSession: AuthSession) => {
    try {
      const payload = JSON.stringify(nextSession);
      sessionStorage.setItem(AUTH_SESSION_KEY, payload);
      if (rememberMe) {
        localStorage.setItem(AUTH_SESSION_KEY, payload);
      } else {
        localStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    setSession(nextSession);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError("Please enter your display name.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const salt = generateSalt();
      const passwordHash = await hashPassword(password, salt);
      const nextProfile: StoredAuthProfile = {
        name: trimmedName,
        email: trimmedEmail,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(nextProfile));
      setProfile(nextProfile);
      persistSession({
        authenticated: true,
        name: nextProfile.name,
        email: nextProfile.email,
      });
    } catch {
      setError("Could not initialize local credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError("");

    if (!password) {
      setError("Enter your password to unlock Cauldron.");
      return;
    }

    setSubmitting(true);
    try {
      const computedHash = await hashPassword(password, profile.salt);
      if (computedHash !== profile.passwordHash) {
        setError("Incorrect password. Please try again.");
        setSubmitting(false);
        return;
      }
      persistSession({
        authenticated: true,
        name: profile.name,
        email: profile.email,
      });
    } catch {
      setError("Authentication check failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAccount = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    try {
      localStorage.removeItem(AUTH_PROFILE_KEY);
      localStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setProfile(null);
    setSession(null);
    setPassword("");
    setConfirmPassword("");
    setError("");
    setConfirmReset(false);
  };

  const isSetup = !profile;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)] editorial-grid select-none">
      {/* Top Bar matching app shell */}
      <header
        data-tauri-drag-region
        className="h-12 px-3 bg-[var(--surface)] border-b border-[var(--border)] grid grid-cols-[1fr_auto_1fr] items-center gap-3 shrink-0"
      >
        <div className="flex items-center gap-2 justify-self-start">
          <div className="flex items-center gap-2 px-1.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            <span>{isSetup ? "Setup Required" : "Workspace Locked"}</span>
          </div>
        </div>

        <div className="justify-self-center flex items-center gap-2">
          <BrandLogo className="w-6 h-6 shrink-0" />
          <span className="text-[14px] font-bold tracking-tight text-[var(--text)]">
            Cauldron
          </span>
        </div>

        <div className="flex items-center gap-0.5 justify-self-end">
          <button
            type="button"
            onClick={() => handleWinAction("minimize")}
            title="Minimize"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleWinAction("maximize")}
            title="Maximize / Restore"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleWinAction("close")}
            title="Close"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-red-600 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Centered Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
        <div className="w-full max-w-sm bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-lg bg-[var(--accent)] text-[var(--primary)] flex items-center justify-center shrink-0">
              {isSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[var(--text)] leading-tight">
                {isSetup ? "Secure Cauldron" : "Sign in to Cauldron"}
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                {isSetup
                  ? "Create a local account to lock your studio"
                  : "Enter your password to unlock your workspace"}
              </p>
            </div>
          </div>

          {!isSetup && profile && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 mb-4 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
              <div className="w-7 h-7 rounded-full bg-[var(--primary)] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {profile.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[var(--text)] truncate">
                  {profile.name}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {profile.email}
                </div>
              </div>
              <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            </div>
          )}

          <form
            onSubmit={isSetup ? handleCreateAccount : handleSignIn}
            className="space-y-3.5"
          >
            {isSetup && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Full Name
                  </label>
                  <Input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Subro"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Email
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Password
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSetup ? "Minimum 6 characters" : "Enter password"}
                  autoFocus={!isSetup}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Confirm Password
                </label>
                <Input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span>Keep me signed in on this device</span>
            </label>

            {error && (
              <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <Button
              type="submit"
              loading={submitting}
              className="w-full h-9 text-xs font-semibold"
            >
              {isSetup ? "Create Account & Unlock" : "Unlock Workspace"}
            </Button>
          </form>

          {!isSetup && (
            <div className="mt-4 pt-3.5 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">
                {confirmReset ? "Click again to confirm reset" : "Local SHA-256 protected"}
              </span>
              <button
                type="button"
                onClick={handleResetAccount}
                className={`cursor-pointer font-medium transition-colors ${
                  confirmReset
                    ? "text-rose-500 hover:text-rose-400"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {confirmReset ? "Confirm Reset" : "Reset account"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
