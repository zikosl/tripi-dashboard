'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  IoBookOutline,
  IoCalendarClearOutline,
  IoGridOutline,
  IoLogOutOutline,
  IoMoonOutline,
  IoPeopleOutline,
  IoSettingsOutline,
  IoSunnyOutline,
  IoWalletOutline,
} from 'react-icons/io5';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AsyncButton } from './async-button';

type Role = 'admin' | 'organizer';

const navigation = {
  admin: [
    ['trips', 'الرحلات', 'Trips', IoBookOutline],
    ['bookings', 'الحجوزات', 'Bookings', IoCalendarClearOutline],
    ['organizers', 'إدارة المنظمين', 'Manage organizers', IoPeopleOutline],
    ['finance', 'العمولات والتسويات', 'Finance & settlements', IoWalletOutline],
  ],
  organizer: [
    ['trips', 'الرحلات', 'Trips', IoBookOutline],
    ['bookings', 'الحجوزات', 'Bookings', IoCalendarClearOutline],
    ['finance', 'الحساب المالي', 'Financial account', IoWalletOutline],
    ['settings', 'إعدادات الوكالة', 'Agency settings', IoSettingsOutline],
  ],
} as const;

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
  const pathname = usePathname();
  const router = useRouter();
  const [sessionReady, setSessionReady] = useState(false);
  const [dark, setDark] = useState(false);
  const overview = `/${locale}/${role}`;

  useEffect(() => {
    const savedTheme = localStorage.getItem('tripi.dashboardTheme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const nextDark = savedTheme ? savedTheme === 'dark' : prefersDark;
    document.documentElement.dataset.theme = nextDark ? 'dark' : 'light';
    setDark(nextDark);
  }, []);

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
        sessionStorage.setItem(
          'tripi.refreshToken',
          refreshed.data.refreshToken,
        );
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

  if (!sessionReady)
    return (
      <main className="route-loading" aria-busy="true">
        <Image
          className="brand-icon loading-icon"
          src="/tripi-dashboard-icon.png"
          width={72}
          height={72}
          alt=""
          priority
        />
        <div className="brand">Tripi</div>
        <span className="spinner large" aria-hidden="true" />
        <p>{ar ? 'جارٍ التحقق من الجلسة…' : 'Checking your session…'}</p>
      </main>
    );

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand brand-lockup" href={overview}>
          <Image
            className="brand-icon"
            src="/tripi-dashboard-icon.png"
            width={40}
            height={40}
            alt=""
            priority
          />
          <span>Tripi</span>
        </Link>
        <div className="tagline">
          {ar ? 'لوحة تحكم تريبي' : 'Tripi Dashboard'}
        </div>
        <div className="workspace-label">
          {role === 'admin'
            ? ar ? 'مساحة الإدارة' : 'Admin workspace'
            : ar ? 'مساحة المنظم' : 'Organizer workspace'}
        </div>
        <nav
          className="nav"
          aria-label={ar ? 'التنقل الرئيسي' : 'Main navigation'}
        >
          <Link
            className={pathname === overview ? 'active' : ''}
            href={overview}
          >
            <IoGridOutline aria-hidden="true" size={18} />
            <span>{ar ? 'نظرة عامة' : 'Overview'}</span>
          </Link>
          {navigation[role].map(([path, arabic, english, Icon]) => {
            const href = `${overview}/${path}`;
            return (
              <Link
                className={pathname === href || pathname.startsWith(`${href}/`) ? 'active' : ''}
                key={path}
                href={href}
              >
                <Icon aria-hidden="true" size={16} />
                <span>{ar ? arabic : english}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <button
            aria-label={dark ? (ar ? 'استخدام الوضع الفاتح' : 'Use light mode') : (ar ? 'استخدام الوضع الداكن' : 'Use dark mode')}
            className="text-button theme-toggle"
            onClick={toggleTheme}
            type="button"
          >
            {dark ? <IoSunnyOutline aria-hidden="true" /> : <IoMoonOutline aria-hidden="true" />}
            <span>{dark ? (ar ? 'الوضع الفاتح' : 'Light mode') : (ar ? 'الوضع الداكن' : 'Dark mode')}</span>
          </button>
          <Link href={`/${locale}/privacy`}>
            {ar ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </Link>
          <Link href={`/${ar ? 'en' : 'ar'}${pathname.slice(3)}`}>
            {ar ? 'English' : 'العربية'}
          </Link>
          <AsyncButton
            className="text-button"
            onAction={logout}
            pendingLabel={ar ? 'جارٍ الخروج…' : 'Signing out…'}
          >
            <IoLogOutOutline aria-hidden="true" size={17} />
            <span>{ar ? 'تسجيل الخروج' : 'Sign out'}</span>
          </AsyncButton>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
