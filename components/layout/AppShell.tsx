"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Home,
  LayoutGrid,
  LogIn,
  Plus,
  RefreshCw,
  Settings,
  User,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getInitials } from "@/lib/utils";

const PRIMARY_NAV = [
  { href: "/", label: "Home", short: "Home", icon: Home, match: (p: string) => p === "/" },
  {
    href: "/subscriptions",
    label: "Subscriptions",
    short: "Subs",
    icon: LayoutGrid,
    match: (p: string) => p.startsWith("/subscriptions"),
  },
  {
    href: "/calendar",
    label: "Calendar",
    short: "Calendar",
    icon: CalendarDays,
    match: (p: string) => p.startsWith("/calendar"),
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const {
    user,
    profileSettings,
    subscriptions,
    syncState,
    unreadReminderCount,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);

  const isLoggedIn = Boolean(user && !user.isAnonymous);
  const activeCount = subscriptions.filter((s) => s.status === "active").length;
  const displayName =
    user?.displayName ||
    profileSettings.displayName ||
    (isLoggedIn ? user?.email?.split("@")[0] || "Account" : "Log in");
  const subLabel = isLoggedIn ? user?.email || "Signed in" : "Sync across devices";
  const initials = getInitials(isLoggedIn ? displayName : "SU");

  const isAuthPage = pathname === "/login";
  if (isAuthPage) {
    return <div className="auth-layout">{children}</div>;
  }

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      {/* Desktop Left Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand-row">
          <Link href="/" className="brand-link">
            <img
              src="/icons/icon-192.svg"
              alt="Subarray"
              className="brand-logo-img"
            />
            {!collapsed && (
              <span className="brand-wordmark-wrap">
                <span className="brand-wordmark">subarray</span>
                <span className="brand-pill-dot" aria-hidden="true" />
              </span>
            )}
          </Link>
          <button
            className="collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav className="side-nav">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`side-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    className="side-nav-bg"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="side-nav-content">
                  <Icon size={19} strokeWidth={2} />
                  {!collapsed && <span>{item.label}</span>}
                  {!collapsed && item.href === "/subscriptions" && activeCount > 0 && (
                    <span className="nav-badge">{activeCount}</span>
                  )}
                </span>
              </Link>
            );
          })}

          <Link
            href="/settings"
            className={`side-nav-item ${pathname.startsWith("/settings") ? "active" : ""}`}
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          >
            {pathname.startsWith("/settings") && (
              <motion.span
                layoutId="sidebar-active-pill"
                className="side-nav-bg"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="side-nav-content">
              <Settings size={19} strokeWidth={2} />
              {!collapsed && <span>Settings</span>}
            </span>
          </Link>
        </nav>

        <div className="sidebar-add-wrap">
          <Link href="/subscriptions/new" className="sidebar-add-btn">
            <Plus size={18} strokeWidth={2.4} />
            {!collapsed && <span>Add subscription</span>}
          </Link>
        </div>

        <div className="sidebar-footer">
          <Link href="/upcoming" className={`sidebar-reminder-link ${pathname === "/upcoming" ? "active" : ""}`}>
            <Bell size={16} />
            {!collapsed && <span>Upcoming</span>}
            {!collapsed && unreadReminderCount > 0 && (
              <span className="nav-badge nav-badge-accent">{unreadReminderCount}</span>
            )}
          </Link>

          <Link href={isLoggedIn ? "/settings" : "/login"} className="sidebar-profile">
            <div className="avatar">{isLoggedIn ? initials : <User size={15} />}</div>
            {!collapsed && (
              <div className="sidebar-profile-copy">
                <strong>{displayName}</strong>
                <span>{subLabel}</span>
              </div>
            )}
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        <header className="topbar">
          <Link href="/" className="mobile-brand">
            <img
              src="/icons/icon-192.svg"
              alt="Subarray"
              className="brand-logo-img"
            />
            <span className="brand-wordmark-wrap">
              <span>subarray</span>
              <span className="brand-pill-dot" aria-hidden="true" />
            </span>
          </Link>

          <div className="topbar-status">
            {!isLoggedIn && (
              <Link href="/login" className="topbar-login-btn">
                <LogIn size={14} />
                <span>Log in</span>
              </Link>
            )}
            {isLoggedIn && syncState === "offline" && (
              <span className="sync-pill sync-offline" title="Offline changes will sync when back online">
                <CloudOff size={13} />
                <span>Offline</span>
              </span>
            )}
            {isLoggedIn && syncState === "syncing" && (
              <span className="sync-pill sync-syncing">
                <RefreshCw size={13} className="spin" />
                <span>Syncing</span>
              </span>
            )}
          </div>

          <div className="topbar-pill">
            <Link href="/subscriptions" className="topbar-icon-btn" aria-label="Subscriptions overview">
              <LayoutGrid size={18} />
            </Link>
            <Link href="/upcoming" className="topbar-icon-btn" aria-label="Upcoming reminders">
              <Bell size={18} />
              {unreadReminderCount > 0 && <span className="notif-dot" />}
            </Link>
            <Link href="/settings" className="topbar-icon-btn" aria-label="Settings">
              <Settings size={18} />
            </Link>
          </div>
        </header>

        <motion.main
          key={pathname}
          className="page-container"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.main>
      </div>

      {/* Mobile Bottom Navigation + Separate Floating Circular Add Button */}
      <div className="mobile-dock">
        <nav className="bottom-nav" aria-label="Mobile navigation">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`bottom-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-active-pill"
                    className="bottom-nav-bg"
                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  />
                )}
                <span className="bottom-nav-content">
                  <Icon size={19} strokeWidth={2.1} />
                  <span>{item.short}</span>
                </span>
              </Link>
            );
          })}
        </nav>

        <Link
          href="/subscriptions/new"
          className="mobile-fab"
          aria-label="Add subscription"
        >
          <Plus size={26} strokeWidth={2.2} />
        </Link>
      </div>
    </div>
  );
}
