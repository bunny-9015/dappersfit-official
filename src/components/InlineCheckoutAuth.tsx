"use client";

import React, { useState } from "react";
import { ShieldCheckIcon } from "./Icons";

interface AuthUser {
  userId: string;
  email: string;
  name: string;
  phone?: string | null;
  role: string;
}

interface Props {
  redirectPath: string;
  onAuthenticated: (user: AuthUser) => void;
}

export default function InlineCheckoutAuth({ redirectPath, onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [regData, setRegData] = useState({ name: "", email: "", phone: "", password: "" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Invalid email or password.");
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err?.message || "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(regData),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not create account.");
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err?.message || "Signup failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-xs">
      <div className="text-center space-y-1">
        <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-200 text-[#996515] flex items-center justify-center mx-auto">
          <ShieldCheckIcon className="w-5 h-5" />
        </div>
        <h3 className="text-base font-serif font-bold text-gray-900">Sign In or Create Account to Pay</h3>
        <p className="text-[11px] text-gray-500">
          Your order, Shiprocket label &amp; live tracking are automatically saved to your account.
        </p>
      </div>

      <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-xl text-xs font-bold">
        <button
          type="button"
          onClick={() => { setMode("login"); setError(null); }}
          className={`py-2 rounded-lg transition cursor-pointer ${
            mode === "login" ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => { setMode("register"); setError(null); }}
          className={`py-2 rounded-lg transition cursor-pointer ${
            mode === "register" ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          {error}
        </div>
      )}

      {mode === "login" ? (
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="email"
            required
            placeholder="Email address"
            value={loginData.email}
            onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={loginData.password}
            onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gray-900 hover:bg-black text-white font-bold text-xs uppercase tracking-wider rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            {loading ? "Signing In..." : "Sign In & Continue to Payment →"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="space-y-2.5">
          <input
            type="text"
            required
            placeholder="Full Name *"
            value={regData.name}
            onChange={(e) => setRegData({ ...regData, name: e.target.value })}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="email"
              required
              placeholder="Email *"
              value={regData.email}
              onChange={(e) => setRegData({ ...regData, email: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
            />
            <input
              type="tel"
              required
              placeholder="10-digit Phone *"
              value={regData.phone}
              onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
            />
          </div>
          <input
            type="password"
            required
            minLength={6}
            placeholder="Create Password (min 6 chars) *"
            value={regData.password}
            onChange={(e) => setRegData({ ...regData, password: e.target.value })}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:bg-white focus:outline-none focus:border-gray-900"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gray-900 hover:bg-black text-white font-bold text-xs uppercase tracking-wider rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            {loading ? "Creating Account..." : "Create Account & Continue →"}
          </button>
        </form>
      )}

      <div className="relative py-0.5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center text-[10px]">
          <span className="bg-white px-2.5 text-gray-400 uppercase tracking-wider font-semibold">Or</span>
        </div>
      </div>

      <a
        href={`/api/auth/google?redirect=${encodeURIComponent(redirectPath)}`}
        className="w-full py-2.5 px-4 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 text-xs font-bold flex items-center justify-center gap-2 transition"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
        </svg>
        <span>Continue with Google</span>
      </a>
    </div>
  );
}
