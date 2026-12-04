import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { ExternalLink, LogOut, type LucideIcon } from 'lucide-react';
import { ClinicLogo, VetTempoLogo } from '@/components/ui/Logo';
import { cn } from '@/lib/cn';
import { t } from '@/i18n';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Count shown on the item (e.g. pending requests). Hidden when 0. */
  badge?: number;
}

export interface ExternalNavLink {
  href: string;
  label: string;
  /** Accessible name, e.g. full service name + "opens in a new tab". */
  title: string;
  icon: LucideIcon;
}

function Badge({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        'grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-destructive-foreground',
        className,
      )}
    >
      {n}
    </span>
  );
}

interface AppLayoutProps {
  /** Active clinic whose brand fills the shell (logo + primary colour). */
  clinic: { name: string; logoWideUrl?: string | null };
  /** Sidebar clinic identity slot — when provided it IS the logo block
      (switcher trigger); otherwise the plain logo is rendered. */
  clinicSwitcher?: ReactNode;
  /** Mobile top-bar switcher — replaces the plain logo when provided. */
  mobileClinicSwitcher?: ReactNode;
  nav: NavItem[];
  externalLinks?: ExternalNavLink[];
  userName: string;
  userSubtitle?: string;
  onSignOut: () => void;
  children: ReactNode;
}

export function AppLayout({
  clinic,
  clinicSwitcher,
  mobileClinicSwitcher,
  nav,
  externalLinks = [],
  userName,
  userSubtitle,
  onSignOut,
  children,
}: AppLayoutProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const bottomnavRef = useRef<HTMLElement>(null);

  // Publish the real top-bar/bottom-nav heights (the nav grows with
  // env(safe-area-inset-bottom)) so full-bleed pages can size to the space
  // between them. Both are hidden at lg+ — the vars read 0 there and the
  // desktop sizing rule doesn't use them.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const set = () => {
      root.style.setProperty('--app-topbar-h', `${topbarRef.current?.offsetHeight ?? 0}px`);
      root.style.setProperty('--app-bottomnav-h', `${bottomnavRef.current?.offsetHeight ?? 0}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    if (topbarRef.current) ro.observe(topbarRef.current);
    if (bottomnavRef.current) ro.observe(bottomnavRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="min-h-dvh bg-background lg:grid lg:grid-cols-[260px_1fr]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-(--radius-md) focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-(--shadow-md)"
      >
        {t('nav.skip')}
      </a>
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-card/60 px-4 pt-6 pb-4 lg:flex">
        {clinicSwitcher ?? (
          <div className="px-2">
            <ClinicLogo
              src={clinic.logoWideUrl}
              name={clinic.name}
              className="h-auto max-h-14 object-contain object-left"
            />
          </div>
        )}
        <nav aria-label={t('nav.main')} className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map((item) => (
            <NavItemLink key={item.to} item={item} />
          ))}
        </nav>
        {externalLinks.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-border pt-3">
            {externalLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                title={link.title}
                aria-label={link.title}
                className="flex items-center gap-3 rounded-(--radius-md) px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <link.icon size={18} />
                {link.label}
                {/* 30px box centers the 14px icon on the same axis as the
                    sign-out button in the user card below. */}
                <span aria-hidden className="ml-auto grid w-[30px] place-items-center opacity-60">
                  <ExternalLink size={14} />
                </span>
              </a>
            ))}
          </div>
        )}
        <UserCard name={userName} subtitle={userSubtitle} onSignOut={onSignOut} />
        <div className="mt-4 flex items-center gap-2 px-3">
          <span className="text-[11px] text-muted-foreground">{t('nav.poweredBy')}</span>
          <VetTempoLogo className="text-sm" />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header
        ref={topbarRef}
        className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card/80 px-4 py-3 backdrop-blur lg:hidden"
      >
        {mobileClinicSwitcher ?? (
          <ClinicLogo
            src={clinic.logoWideUrl}
            name={clinic.name}
            className="h-auto max-h-9 min-w-0 max-w-[55vw] object-contain object-left"
          />
        )}
        <div className="flex items-center gap-1">
          {externalLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              title={link.title}
              aria-label={link.title}
              className="inline-flex h-9 items-center gap-1.5 rounded-(--radius-md) px-2 text-xs font-medium text-muted-foreground hover:bg-secondary"
            >
              <link.icon size={18} />
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-md) text-muted-foreground hover:bg-secondary"
            aria-label={t('common.signOut')}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div className="flex min-w-0 flex-col">
        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 lg:px-10 lg:py-10 lg:pb-10"
        >
          {children}
        </main>

        {/* Mobile bottom nav */}
        <nav
          ref={bottomnavRef}
          aria-label={t('nav.main')}
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-card/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden"
        >
          {nav.map((item) => (
            <MobileNavItem key={item.to} item={item} />
          ))}
        </nav>
      </div>
    </div>
  );
}

function NavItemLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-(--radius-md) px-3 py-2.5 text-sm font-medium transition-colors',
          isActive
            ? 'bg-primary text-primary-foreground shadow-(--shadow-sm)'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
        )
      }
    >
      <Icon size={18} />
      {item.label}
      <Badge n={item.badge} className="ml-auto" />
    </NavLink>
  );
}

function MobileNavItem({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex flex-1 flex-col items-center gap-1 rounded-(--radius-sm) py-1.5 text-[11px] font-medium',
          isActive ? 'text-primary' : 'text-muted-foreground',
        )
      }
    >
      <span className="relative">
        <Icon size={20} />
        <Badge n={item.badge} className="absolute -right-3 -top-2" />
      </span>
      {item.label}
    </NavLink>
  );
}

function UserCard({
  name,
  subtitle,
  onSignOut,
}: {
  name: string;
  subtitle?: string;
  onSignOut: () => void;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div className="mt-4 flex items-center gap-3 rounded-(--radius-md) border border-border bg-card p-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light font-semibold text-primary">
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {subtitle && (
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onSignOut}
        className="inline-flex h-8 w-8 items-center justify-center rounded-(--radius-sm) text-muted-foreground hover:bg-secondary hover:text-foreground"
        aria-label={t('common.signOut')}
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}
