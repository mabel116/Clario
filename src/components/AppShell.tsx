'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useAuth } from '../lib/auth/provider';
import { resolveActiveNav, NavItem } from '../lib/navigation';
import { buildListScrollKey, clearListScroll } from '../lib/scroll-restoration';
import {
  Home,
  FileText,
  CreditCard,
  Users,
  Settings,
  PanelLeft,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  type LucideIcon,
} from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './ui/dropdown-menu';
import { SyncIndicator } from './SyncIndicator';
import { cn } from '../lib/utils';

const primaryNavItems: Array<{
  name: string;
  href: string;
  id: NavItem;
  icon: LucideIcon;
}> = [
  { name: 'Dashboard', href: '/', id: 'dashboard', icon: Home },
  { name: 'Invoices', href: '/invoices', id: 'invoices', icon: FileText },
  { name: 'Clients', href: '/clients', id: 'clients', icon: Users },
  { name: 'Payments', href: '/payments', id: 'payments', icon: CreditCard },
];

const allMobileNavItems = [
  ...primaryNavItems,
  {
    name: 'Settings',
    href: '/settings',
    id: 'settings' as NavItem,
    icon: Settings,
  },
];

function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="h-10 w-full rounded-xl bg-gray-50 dark:bg-[#1c1c21] border border-gray-200 dark:border-[#27272a] animate-pulse" />
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className="h-10 px-3.5 rounded-xl text-sm font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21] transition-colors tap-target w-full flex items-center justify-between select-none"
      aria-label="Toggle dark mode"
    >
      <span className="flex items-center gap-3">
        {isDark ? (
          <Moon className="h-4 w-4 text-blue-400" strokeWidth={2} />
        ) : (
          <Sun className="h-4 w-4 text-amber-500" strokeWidth={2} />
        )}
        <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
      </span>
      <span
        className={cn(
          'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out',
          isDark ? 'bg-blue-600' : 'bg-gray-300'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white ring-0 transition duration-200 ease-in-out',
            isDark ? 'translate-x-3' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}

function PrimaryNavigationLinks() {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const activeNav = resolveActiveNav(pathname, searchParams?.toString() || '');

  return (
    <nav className="space-y-1">
      {primaryNavItems.map((item) => {
        const isActive = item.id === activeNav;
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={false}
            onClick={() => clearListScroll(buildListScrollKey(item.href, ''))}
            className={cn(
              'flex items-center gap-3 h-10 sm:h-9 px-3.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-[13px] transition-colors tap-target',
              isActive
                ? 'bg-blue-600 text-white font-medium shadow-none'
                : 'font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21]'
            )}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                isActive
                  ? 'text-white'
                  : 'text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300'
              )}
              strokeWidth={2}
            />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function PrimaryNavigationLinksFallback() {
  const pathname = usePathname() || '/';
  const activeNav = resolveActiveNav(pathname, '');

  return (
    <nav className="space-y-1">
      {primaryNavItems.map((item) => {
        const isActive = item.id === activeNav;
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={false}
            onClick={() => clearListScroll(buildListScrollKey(item.href, ''))}
            className={cn(
              'flex items-center gap-3 h-10 sm:h-9 px-3.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-[13px] transition-colors tap-target',
              isActive
                ? 'bg-blue-600 text-white font-medium shadow-none'
                : 'font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21]'
            )}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                isActive
                  ? 'text-white'
                  : 'text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300'
              )}
              strokeWidth={2}
            />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SettingsSidebarLink() {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const activeNav = resolveActiveNav(pathname, searchParams?.toString() || '');
  const isActive = activeNav === 'settings';

  return (
    <Link
      href="/settings"
      prefetch={false}
      className={cn(
        'flex items-center gap-3 h-10 sm:h-9 px-3.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-[13px] transition-colors tap-target',
        isActive
          ? 'bg-blue-600 text-white font-medium shadow-none'
          : 'font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21]'
      )}
      aria-current={isActive ? 'page' : undefined}
    >
      <Settings
        className={cn(
          'h-4 w-4 shrink-0 transition-colors',
          isActive
            ? 'text-white'
            : 'text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300'
        )}
        strokeWidth={2}
      />
      <span>Settings</span>
    </Link>
  );
}

function SettingsSidebarLinkFallback() {
  return (
    <Link
      href="/settings"
      prefetch={false}
      className="flex items-center gap-3 h-10 sm:h-9 px-3.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-[13px] font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21] transition-colors tap-target"
    >
      <Settings
        className="h-4 w-4 shrink-0 text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300 transition-colors"
        strokeWidth={2}
      />
      <span>Settings</span>
    </Link>
  );
}

function MobileNavLinks({
  pendingNavHref,
  onNavigate,
}: {
  pendingNavHref: string | null;
  onNavigate: (href: string, currentPathname: string) => void;
}) {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const activeNav = resolveActiveNav(pathname, searchParams?.toString() || '');

  return (
    <nav className="space-y-1.5">
      {allMobileNavItems.map((item) => {
        const isActive = item.id === activeNav;
        const isPending = pendingNavHref === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={false}
            onClick={() => {
              clearListScroll(buildListScrollKey(item.href, ''));
              onNavigate(item.href, pathname);
            }}
            className={cn(
              'flex items-center gap-3 h-10 px-3.5 rounded-xl text-base transition-colors tap-target',
              isActive
                ? 'bg-blue-600 text-white font-medium shadow-none'
                : isPending
                ? 'bg-gray-100 text-gray-900 font-medium dark:bg-[#1c1c21] dark:text-white'
                : 'font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21]'
            )}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                isActive
                  ? 'text-white'
                  : isPending
                  ? 'text-gray-900 dark:text-white'
                  : 'text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300'
              )}
              strokeWidth={2}
            />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function MobileNavLinksFallback({
  pendingNavHref,
  onNavigate,
}: {
  pendingNavHref: string | null;
  onNavigate: (href: string, currentPathname: string) => void;
}) {
  const pathname = usePathname() || '/';
  const activeNav = resolveActiveNav(pathname, '');

  return (
    <nav className="space-y-1.5">
      {allMobileNavItems.map((item) => {
        const isActive = item.id === activeNav;
        const isPending = pendingNavHref === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={false}
            onClick={() => {
              clearListScroll(buildListScrollKey(item.href, ''));
              onNavigate(item.href, pathname);
            }}
            className={cn(
              'flex items-center gap-3 h-10 px-3.5 rounded-xl text-base transition-colors tap-target',
              isActive
                ? 'bg-blue-600 text-white font-medium shadow-none'
                : isPending
                ? 'bg-gray-100 text-gray-900 font-medium dark:bg-[#1c1c21] dark:text-white'
                : 'font-normal text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-[#1c1c21]'
            )}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                isActive
                  ? 'text-white'
                  : isPending
                  ? 'text-gray-900 dark:text-white'
                  : 'text-gray-400 dark:text-zinc-500 group-hover:text-gray-700 dark:group-hover:text-zinc-300'
              )}
              strokeWidth={2}
            />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function HeaderTitle() {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const activeNav = resolveActiveNav(pathname, searchParams?.toString() || '');
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      setIsPreviewMode(Boolean(customEvent.detail));
    };
    window.addEventListener('clario:preview-mode', handler);
    return () => window.removeEventListener('clario:preview-mode', handler);
  }, []);

  if (pathname === '/invoices/new') {
    return (
      <div className="flex items-center text-[13px] select-none min-w-0">
        <FileText
          className="h-4 w-4 text-gray-500 dark:text-zinc-400 mr-2 shrink-0"
          strokeWidth={2}
        />
        {/* Mobile: Option 7B clean module link */}
        <Link
          className="sm:hidden font-semibold text-gray-900 dark:text-white no-underline truncate"
          href="/invoices"
          prefetch={false}
        >
          Invoices
        </Link>
        {/* Desktop: Full interactive breadcrumbs */}
        <div className="hidden sm:flex sm:items-center">
          <Link
            href="/invoices"
            prefetch={false}
            className="hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer font-normal text-gray-500 dark:text-zinc-400 no-underline"
          >
            Invoices
          </Link>
          <span className="text-gray-300 dark:text-zinc-600 mx-1.5">/</span>
          {isPreviewMode ? (
            <>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('clario:switch-to-form'))}
                className="hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer font-normal text-gray-500 dark:text-zinc-400"
              >
                Create Invoice
              </button>
              <span className="text-gray-300 dark:text-zinc-600 mx-1.5">/</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                Preview Invoice
              </span>
            </>
          ) : (
            <span className="font-semibold text-gray-900 dark:text-white">
              Create Invoice
            </span>
          )}
        </div>
      </div>
    );
  }

  if (pathname.startsWith('/invoices/') && pathname !== '/invoices' && !pathname.startsWith('/invoices/new')) {
    const parts = pathname.split('/').filter(Boolean);
    const invoiceId = parts[1];
    const isEditRoute = parts[2] === 'edit';

    return (
      <div className="flex items-center text-[13px] select-none min-w-0">
        <FileText
          className="h-4 w-4 text-gray-500 dark:text-zinc-400 mr-2 shrink-0"
          strokeWidth={2}
        />
        {/* Mobile: Option 7B clean module link */}
        <Link
          className="sm:hidden font-semibold text-gray-900 dark:text-white no-underline truncate"
          href="/invoices"
          prefetch={false}
        >
          Invoices
        </Link>
        {/* Desktop: Full interactive breadcrumbs */}
        <div className="hidden sm:flex sm:items-center">
          <Link
            href="/invoices"
            prefetch={false}
            className="hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer font-normal text-gray-500 dark:text-zinc-400 no-underline"
          >
            Invoices
          </Link>
          <span className="text-gray-300 dark:text-zinc-600 mx-1.5 font-normal">/</span>
          {!isEditRoute ? (
            <span className="font-semibold text-gray-900 dark:text-white">View Invoice</span>
          ) : (
            <>
              <Link
                href={`/invoices/${invoiceId}`}
                prefetch={false}
                className="hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer font-normal text-gray-500 dark:text-zinc-400 no-underline"
              >
                View Invoice
              </Link>
              <span className="text-gray-300 dark:text-zinc-600 mx-1.5 font-normal">/</span>
              <span className="font-semibold text-gray-900 dark:text-white">Edit Invoice</span>
            </>
          )}
        </div>
      </div>
    );
  }

  const titles: Record<NavItem, string> = {
    dashboard: 'Dashboard',
    invoices: 'Invoices',
    payments: 'Payments',
    clients: 'Clients',
    settings: 'Settings',
  };

  return (
    <h1 className="text-[14px] font-medium text-gray-700 dark:text-zinc-300">
      {titles[activeNav] || 'Dashboard'}
    </h1>
  );
}

function HeaderTitleFallback() {
  return (
    <h1 className="text-[14px] font-medium text-gray-700 dark:text-zinc-300">
      Dashboard
    </h1>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  const pathname = usePathname() || '';
  const isFlushInvoiceRoute = pathname.startsWith('/invoices/') && pathname !== '/invoices';

  // Close mobile drawer only after the target route mounts so the outgoing page isn't exposed mid-transition
  useEffect(() => {
    setMobileMenuOpen(false);
    setPendingNavHref(null);
  }, [pathname]);

  // Safety fallback: clear pending state and close drawer if a transition stalls or cancels offline
  useEffect(() => {
    if (!pendingNavHref) return;
    const timer = window.setTimeout(() => {
      setPendingNavHref(null);
      setMobileMenuOpen(false);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [pendingNavHref]);

  const handleMobileNavigate = (href: string, currentPathname: string) => {
    if (href === currentPathname) {
      setPendingNavHref(null);
      setMobileMenuOpen(false);
      return;
    }
    setPendingNavHref(href);
  };

  // Sync theme-color meta tag with active theme for installed PWAs
  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === 'dark' ? '#09090b' : '#ffffff';
    const metaTags = document.querySelectorAll('meta[name="theme-color"]');
    if (metaTags.length > 0) {
      metaTags.forEach((tag) => tag.setAttribute('content', color));
    } else {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      meta.setAttribute('content', color);
      document.head.appendChild(meta);
    }
  }, [resolvedTheme]);

  // Close mobile drawer on ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    if (mobileMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="fixed inset-0 w-screen h-dvh overflow-hidden flex flex-col md:flex-row bg-white dark:bg-[#09090b] text-gray-900 dark:text-white">
      {/* Desktop Sidebar */}
      <aside className="w-64 border-r border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-col justify-between hidden md:flex shrink-0 sticky top-0 h-dvh overflow-hidden p-4 select-none">
        {/* Top Section */}
        <div className="space-y-6">
          {/* Brand Logo & Layout Toggle */}
          <div className="flex items-center justify-between px-2 py-1">
            <Link
              href="/"
              prefetch={false}
              className="flex items-center gap-2.5 tap-target hover:opacity-85 transition-opacity"
            >
              <div className="h-8 w-8 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-base text-white">
                C
              </div>
              <span className="font-extrabold tracking-tight text-gray-900 dark:text-white text-lg">
                Clario
              </span>
            </Link>
            <PanelLeft className="h-4 w-4 text-gray-400 dark:text-zinc-500" aria-hidden="true" strokeWidth={2} />
          </div>

          {/* Primary Navigation Items */}
          <Suspense fallback={<PrimaryNavigationLinksFallback />}>
            <PrimaryNavigationLinks />
          </Suspense>
        </div>

        {/* Bottom Section */}
        <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-[#27272a]">
          {/* Settings Link */}
          <Suspense fallback={<SettingsSidebarLinkFallback />}>
            <SettingsSidebarLink />
          </Suspense>

          {/* Dark Mode Toggle */}
          <ThemeToggle />

          {/* Sync Indicator */}
          <div className="pt-1">
            <SyncIndicator className="w-full px-3.5 py-1" />
          </div>

          {/* User Profile Info & Sign Out */}
          <div className="pt-2 border-t border-gray-100 dark:border-[#27272a]/60 flex items-center justify-between px-1">
            <div className="min-w-0 flex-1 pr-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-zinc-500">
                Logged in
              </p>
              <p
                className="text-xs font-medium text-gray-700 dark:text-zinc-300 truncate"
                title={user?.email || ''}
              >
                {user?.email || 'Freelancer'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={signOut}
              className="text-gray-400 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400 tap-target h-8 w-8"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" strokeWidth={2} />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Column with Top Global Header */}
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        {/* Top Global Header */}
        <header className="h-16 shrink-0 border-b border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#09090b] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 touch-none select-none">
          {/* Left: Hamburger Menu (Mobile) & Breadcrumb Context */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white tap-target"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" strokeWidth={2} />
            </Button>

            <Suspense fallback={<HeaderTitleFallback />}>
              <HeaderTitle />
            </Suspense>
          </div>

          {/* Right: User Profile Avatar */}
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex items-center gap-2 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-[#1c1c21] transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 tap-target"
                  aria-label="User account menu"
                >
                  <div className="h-8 w-8 rounded-full bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20 flex items-center justify-center font-semibold text-xs uppercase select-none">
                    {user?.email ? user.email.slice(0, 2) : 'CL'}
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-3 py-2 border-b border-gray-100 dark:border-[#27272a]">
                  <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                    {user?.email}
                  </p>
                  <p className="text-[10px] text-gray-500 dark:text-zinc-400 uppercase tracking-wider mt-0.5">
                    Solo Freelancer
                  </p>
                </div>
                <DropdownMenuItem asChild>
                  <Link href="/settings" prefetch={false} className="flex items-center gap-2 cursor-pointer w-full">
                    <Settings className="h-4 w-4" strokeWidth={2} />
                    <span>Settings</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={signOut}
                  className="text-rose-600 dark:text-rose-400 focus:text-rose-600 dark:focus:text-rose-400 flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Content Area */}
        <main
          id="clario-main-scroll"
          className={cn(
            'flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain bg-white dark:bg-[#09090b] text-gray-900 dark:text-white',
            isFlushInvoiceRoute ? 'p-0' : 'p-4 sm:p-6 lg:p-8'
          )}
        >
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop Scrim */}
          <div
            className="fixed inset-0 bg-black/50 transition-opacity animate-in fade-in"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-Over Drawer Content */}
          <div className="relative z-50 w-72 max-w-[85vw] bg-white dark:bg-[#121215] border-r border-gray-200 dark:border-[#27272a] flex flex-col justify-between p-5 animate-in slide-in-from-left duration-200">
            {/* Top Brand & Close */}
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Link
                  href="/"
                  prefetch={false}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 tap-target hover:opacity-85 transition-opacity"
                >
                  <div className="h-8 w-8 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-base text-white">
                    C
                  </div>
                  <span className="font-extrabold tracking-tight text-gray-900 dark:text-white text-lg">
                    Clario
                  </span>
                </Link>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-gray-400 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white tap-target"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" strokeWidth={2} />
                </Button>
              </div>

              {/* Mobile Navigation Items */}
              <Suspense
                fallback={
                  <MobileNavLinksFallback
                    pendingNavHref={pendingNavHref}
                    onNavigate={handleMobileNavigate}
                  />
                }
              >
                <MobileNavLinks
                  pendingNavHref={pendingNavHref}
                  onNavigate={handleMobileNavigate}
                />
              </Suspense>
            </div>

            {/* Bottom Actions */}
            <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-[#27272a]">
              <ThemeToggle />

              <div className="pt-1">
                <SyncIndicator className="w-full px-3.5 py-1" />
              </div>

              <div className="pt-2 border-t border-gray-100 dark:border-[#27272a]/60 flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-zinc-500">
                    Logged in
                  </p>
                  <p
                    className="text-xs font-medium text-gray-700 dark:text-zinc-300 truncate"
                    title={user?.email || ''}
                  >
                    {user?.email || 'Freelancer'}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    signOut();
                  }}
                  className="text-rose-600 dark:text-rose-400 tap-target h-9 w-9"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4.5 w-4.5" strokeWidth={2} />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
