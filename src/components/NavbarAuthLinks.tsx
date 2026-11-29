"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserIcon, CrownIcon, PackageIcon } from "./Icons";

interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: "CUSTOMER" | "ADMIN";
}

export function NavbarDesktopAuthLinks() {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionUser | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setSession(d?.user || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  if (!session) return null;

  return (
    <>
      <Link
        href="/account"
        className="border-transparent text-gray-700 hover:text-black inline-flex items-center gap-1.5 px-1 pt-1 border-b-2 text-xs font-brand font-semibold uppercase tracking-wider"
      >
        <PackageIcon className="w-3.5 h-3.5 text-[#996515]" />
        <span>My Orders</span>
      </Link>
      {session.role === "ADMIN" && (
        <Link
          href="/admin/orders"
          className="border-transparent text-amber-700 hover:text-black inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-brand font-bold uppercase tracking-wider bg-amber-50 border border-amber-200 ml-4 transition"
        >
          <CrownIcon className="w-3.5 h-3.5" />
          <span>Admin Portal</span>
        </Link>
      )}
    </>
  );
}

export function NavbarRightAuthActions() {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) {
          setSession(d?.user || null);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  if (!loaded) {
    return (
      <Link
        href="/login"
        className="inline-flex items-center text-xs font-brand font-bold uppercase tracking-wider bg-black text-white hover:bg-neutral-800 px-3.5 py-1.5 rounded-full transition shadow-xs"
      >
        Sign In
      </Link>
    );
  }

  return (
    <>
      {session?.role === "ADMIN" && (
        <Link
          href="/admin/orders"
          className="inline-flex sm:hidden items-center gap-1 px-2 py-1 rounded-lg text-xs font-brand font-bold bg-amber-50 text-amber-900 border border-amber-200 shadow-xs uppercase tracking-wider"
        >
          <CrownIcon className="w-3.5 h-3.5" />
          <span>Admin</span>
        </Link>
      )}
      {session ? (
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 text-xs font-brand font-semibold text-gray-700 hover:text-black px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50 transition"
        >
          <UserIcon className="w-3.5 h-3.5 text-[#996515]" />
          <span>{session.name.split(" ")[0]}</span>
        </Link>
      ) : (
        <Link
          href="/login"
          className="inline-flex items-center text-xs font-brand font-bold uppercase tracking-wider bg-black text-white hover:bg-neutral-800 px-3.5 py-1.5 rounded-full transition shadow-xs"
        >
          Sign In
        </Link>
      )}
    </>
  );
}
