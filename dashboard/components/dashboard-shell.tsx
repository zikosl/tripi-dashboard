'use client';

import Link from 'next/link';
import {
  Building2,
  CalendarCheck2,
  ChevronRight,
  Compass,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AsyncButton } from './async-button';
import { PwaInstallButton } from './shell/pwa-install-button';

type Role = 'admin' | 'organizer';

type CreditSnippet = {
  status?: string;
  creditBalance: string;
  creditExempt: boolean;
  allowNegativeCredit: boolean;
  canAcceptBookings: boolean;
  lowCreditAlert: boolean;
};

const navigation = {
  admin: [
    { path: '', ar: 'نظرة عامة', en: 'Overview', Icon: LayoutDashboard },
    { path: 'trips', ar: 'الرحلات', en: 'Trips', Icon: Compass },
    { path: 'bookings', ar: 'الحجوزات', en: 'Bookings', Icon: CalendarCheck2 },
    { path: 'organizers', ar: 'الوكالات', en: 'Agencies', Icon: Building2 },
    { path: 'finance', ar: 'رصيد الوكالات', en: 'Credits', Icon: Wallet },
    { path: 'support', ar: 'تذاكر الدعم', en: 'Support', Icon: LifeBuoy },
    { path: 'settings', ar: 'حسابي', en: 'Profile', Icon: Settings },
  ],
  organizer: [
    { path: '', ar: 'نظرة عامة', en: 'Overview', Icon: LayoutDashboard },
    { path: 'trips', ar: 'رحلاتي', en: 'Trips', Icon: Compass },
    { path: 'bookings', ar: 'الحجوزات', en: 'Bookings', Icon: CalendarCheck2 },
    { path: 'finance', ar: 'رصيدي', en: 'My credit', Icon: Wallet },
    { path: 'support', ar: 'الدعم', en: 'Support', Icon: LifeBuoy },
    { path: 'settings', ar: 'الإعدادات', en: 'Settings', Icon: Settings },
  ],
} as const;

function switchLocalePath(pathname: string, nextLocale: 'ar' | 'en') {
  if (/^\/(ar|en)(\/|$)/.test(pathname)) {
    return pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${nextLocale}`);
  }
  return `/${nextLocale}${pathname}`;
}

export function DashboardShell({
  locale,
  role,
  children,
}: {
  locale: string;
  role: Role;
  children: React.ReactNode;
}) {
  const ar = locale === 'ar';
  const nextLocale: 'ar' | 'en' = ar ? 'en' : 'ar';
  const pathname = usePathname();
  const router = useRouter();
  const [sessionReady, setSessionReady] = useState(false);
  const [dark, setDark] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [credit, setCredit] = useState<CreditSnippet | null>(null);
  const overview = `/${locale}/${role}`;

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark');
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    if (role !== 'organizer' || !sessionReady) return;
    const accessToken = sessionStorage.getItem('tripi.accessToken');
    if (!accessToken) return;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
    fetch(`${apiUrl}/dashboard/credit/summary`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as { data?: CreditSnippet };
        if (json.data) setCredit(json.data);
      })
      .catch(() => undefined);
  }, [pathname, role, sessionReady]);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
    const controller = new AbortController();
    async function validate() {
      let accessToken = sessionStorage.getItem('tripi.accessToken');
      if (!accessToken) throw new Error('Unauthorized');
      let response = await fetch(`${apiUrl}/auth/me`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Accept-Language': locale,
        },
        signal: controller.signal,
      });
      if (response.status === 401) {
        const refreshToken = sessionStorage.getItem('tripi.refreshToken');
        if (!refreshToken) throw new Error('Unauthorized');
        const refresh = await fetch(`${apiUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
          signal: controller.signal,
        });
        if (!refresh.ok) throw new Error('Unauthorized');
        const refreshed = (await refresh.json()) as {
          data?: { accessToken: string; refreshToken: string };
        };
        if (!refreshed.data) throw new Error('Unauthorized');
        sessionStorage.setItem('tripi.accessToken', refreshed.data.accessToken);
        sessionStorage.setItem('tripi.refreshToken', refreshed.data.refreshToken);
        accessToken = refreshed.data.accessToken;
        response = await fetch(`${apiUrl}/auth/me`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Accept-Language': locale,
          },
          signal: controller.signal,
        });
      }
      if (!response.ok) throw new Error('Unauthorized');
      const payload = (await response.json()) as { data?: { role?: string } };
      const userRole = payload.data?.role;
      const allowed =
        role === 'admin'
          ? userRole === 'SUPER_ADMIN'
          : userRole === 'ORGANIZER_ADMIN' || userRole === 'ORGANIZER_STAFF';
      if (!allowed) throw new Error('Forbidden');
      setSessionReady(true);

      if (role === 'organizer') {
        fetch(`${apiUrl}/dashboard/credit/summary`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
          signal: controller.signal,
        })
          .then(async (res) => {
            if (!res.ok) return;
            const json = (await res.json()) as { data?: CreditSnippet };
            if (json.data) setCredit(json.data);
          })
          .catch(() => undefined);
      }
    }
    void validate().catch((error) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      sessionStorage.removeItem('tripi.accessToken');
      sessionStorage.removeItem('tripi.refreshToken');
      router.replace(`/${locale}/login`);
    });

    return () => controller.abort();
  }, [locale, role, router]);

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    document.documentElement.dataset.theme = nextDark ? 'dark' : 'light';
    localStorage.setItem('tripi.dashboardTheme', nextDark ? 'dark' : 'light');
  }

  async function logout() {
    const refreshToken = sessionStorage.getItem('tripi.refreshToken');
    if (refreshToken) {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';
      await fetch(`${apiUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => undefined);
    }
    sessionStorage.removeItem('tripi.accessToken');
    sessionStorage.removeItem('tripi.refreshToken');
    router.replace(`/${locale}/login`);
  }

  const navItems = navigation[role];
  const activeItem =
    navItems.find((item) => {
      const href = item.path ? `${overview}/${item.path}` : overview;
      return item.path === ''
        ? pathname === overview
        : pathname === href || pathname.startsWith(`${href}/`);
    }) ?? navItems[0];

  const isLinkActive = (path: string) => {
    const href = path ? `${overview}/${path}` : overview;
    return path === ''
      ? pathname === overview
      : pathname === href || pathname.startsWith(`${href}/`);
  };

  if (!sessionReady) {
    return (
      <main className="route-loading" aria-busy="true">
        <div className="brand-mark loading-icon" aria-hidden="true">T</div>
        <div className="brand">Tripi</div>
        <span className="spinner large" aria-hidden="true" />
        <p>{ar ? 'جارٍ التحقق من الجلسة…' : 'Checking your session…'}</p>
      </main>
    );
  }

  const formattedCredit = credit
    ? `${new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(Number(credit.creditBalance))} DZD`
    : null;

  const creditWidget =
    role === 'organizer' && credit ? (
      <Link
        href={`${overview}/finance`}
        className={`sidebar-credit-card${
          !credit.canAcceptBookings
            ? ' is-danger'
            : credit.lowCreditAlert
              ? ' is-warning'
              : ''
        }`}
      >
        <div className="sidebar-credit-top">
          <span>{ar ? 'رصيد الوكالة' : 'Agency credit'}</span>
          <span className="sidebar-credit-dot" aria-hidden="true" />
        </div>
        <div className="sidebar-credit-value ltr-data">
          {credit.creditExempt ? (ar ? 'مجاني' : 'Free mode') : formattedCredit}
        </div>
        <div className="sidebar-credit-meta">
          {!credit.canAcceptBookings
            ? ar
              ? 'أضف رصيدًا لفتح الحجز'
              : 'Top up to accept bookings'
            : credit.lowCreditAlert
              ? ar
                ? 'رصيد منخفض'
                : 'Low balance'
              : ar
                ? 'الحجز مفعّل'
                : 'Accepting bookings'}
        </div>
      </Link>
    ) : null;

  const sidebarBody = (
    <>
      <Link className="brand-lockup" href={overview}>
        <span className="brand-mark" aria-hidden="true">T</span>
        <span className="brand">Tripi</span>
      </Link>
      <div className="tagline">
        {ar ? 'منصة إدارة الرحلات' : 'Group travel workspace'}
      </div>

      <div className="workspace-label">
        {role === 'admin'
          ? ar
            ? 'مساحة الإدارة'
            : 'Admin workspace'
          : ar
            ? 'مساحة الوكالة'
            : 'Agency workspace'}
      </div>

      <nav className="nav" aria-label={ar ? 'التنقل الرئيسي' : 'Main navigation'}>
        {navItems.map(({ path, ar: arLabel, en: enLabel, Icon }) => {
          const href = path ? `${overview}/${path}` : overview;
          return (
            <Link
              key={path || 'overview'}
              className={isLinkActive(path) ? 'active' : ''}
              href={href}
            >
              <Icon strokeWidth={1.8} aria-hidden="true" />
              <span>{ar ? arLabel : enLabel}</span>
            </Link>
          );
        })}
      </nav>

      {creditWidget}

      <div className="sidebar-footer">
        <Link href={`/${locale}/privacy`}>
          <span>{ar ? 'سياسة الخصوصية' : 'Privacy Policy'}</span>
        </Link>
        <AsyncButton
          className="text-button"
          onAction={logout}
          pendingLabel={ar ? 'جارٍ الخروج…' : 'Signing out…'}
        >
          <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
          <span>{ar ? 'تسجيل الخروج' : 'Sign out'}</span>
        </AsyncButton>
      </div>
    </>
  );

  return (
    <div className="shell">
      <aside className="sidebar">{sidebarBody}</aside>

      {drawerOpen && (
        <>
          <div
            className="drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="mobile-drawer"
            aria-label={ar ? 'القائمة' : 'Navigation menu'}
          >
            <div className="mobile-drawer-head">
              <span className="brand">{ar ? 'القائمة' : 'Menu'}</span>
              <button
                type="button"
                className="topbar-icon-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label={ar ? 'إغلاق القائمة' : 'Close menu'}
              >
                <X size={18} />
              </button>
            </div>
            {sidebarBody}
          </aside>
        </>
      )}

      <div className="app-column">
        <header className="topbar">
          <div className="topbar-start">
            <button
              type="button"
              className="topbar-icon-btn mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label={ar ? 'فتح القائمة' : 'Open menu'}
            >
              <Menu size={18} />
            </button>
            <div className="topbar-breadcrumb">
              <span>
                {role === 'admin'
                  ? ar
                    ? 'الإدارة'
                    : 'Admin'
                  : ar
                    ? 'الوكالة'
                    : 'Agency'}
              </span>
              <ChevronRight size={14} className="rtl-flip" aria-hidden="true" />
              <strong>{ar ? activeItem.ar : activeItem.en}</strong>
            </div>
          </div>

          <div className="topbar-end">
            <PwaInstallButton ar={ar} />
            <Link
              className="topbar-chip"
              href={switchLocalePath(pathname, nextLocale)}
              aria-label={ar ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Globe size={16} aria-hidden="true" />
              <span className="hide-xs">{ar ? 'EN' : 'العربية'}</span>
            </Link>

            <button
              type="button"
              className="topbar-icon-btn"
              onClick={toggleTheme}
              aria-label={
                dark
                  ? ar
                    ? 'الوضع الفاتح'
                    : 'Switch to light mode'
                  : ar
                    ? 'الوضع الداكن'
                    : 'Switch to dark mode'
              }
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button
              type="button"
              className="topbar-icon-btn"
              onClick={() => void logout()}
              aria-label={ar ? 'تسجيل الخروج' : 'Sign out'}
              title={ar ? 'تسجيل الخروج' : 'Sign out'}
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <main className="main">{children}</main>
      </div>

      <nav
        className="mobile-bottom-nav"
        aria-label={ar ? 'التنقل السريع' : 'Quick navigation'}
      >
        {navItems.map(({ path, ar: arLabel, en: enLabel, Icon }) => {
          const href = path ? `${overview}/${path}` : overview;
          return (
            <Link
              key={path || 'overview'}
              className={isLinkActive(path) ? 'active' : ''}
              href={href}
            >
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              <span>{ar ? arLabel : enLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
