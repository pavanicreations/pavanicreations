'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Menu,
  X,
  ChevronDown,
  ShoppingCart,
  UserRound,
  Package,
  Heart,
  LogOut,
  KeyRound,
  House,
  Layers3,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCartStore } from '@/stores/cart-store';
import { useCartHydrated } from '@/hooks/use-cart-hydrated';
import { useLikedStore } from '@/stores/liked-store';
import { useLikedHydrated } from '@/hooks/use-liked-hydrated';
import { useStoreSettings } from '@/components/store-settings-provider';
import { BrandLogo } from '@/components/layout/brand-logo';
import { NavbarSearch } from '@/components/layout/navbar-search';
import { useCustomerAuth } from '@/components/customer-auth-provider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/collections', label: 'Collections', hasDropdown: true },
  { href: '/#new-arrivals', label: 'New Arrivals' },
  { href: '/about', label: 'About Us' },
  { href: '/contact', label: 'Contact' },
];

const mobileNavLinks = [
  { href: '/', label: 'Home', icon: House },
  { href: '/collections', label: 'Collections', icon: Layers3 },
  { href: '/#new-arrivals', label: 'New Arrivals', icon: Sparkles },
];

export function Navbar() {
  const pathname = usePathname();
  const itemCount = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const cartHydrated = useCartHydrated();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { customer, isLoading: authLoading, logout, openLogin, openChangePassword } = useCustomerAuth();

  const closeMobileMenu = () => setMobileOpen(false);

  const askLogout = () => {
    closeMobileMenu();
    setProfileOpen(false);
    setLogoutOpen(true);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutOpen(false);
      toast.success('You are logged out');
    } catch {
      toast.error('Could not log out');
    } finally {
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) return;

    const onPointerDown = (event: globalThis.MouseEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  const displayCount = cartHydrated ? itemCount : null;
  const likedHydrated = useLikedHydrated();
  const likedCount = useLikedStore((s) => s.items.length);
  const settings = useStoreSettings();
  const ordersHref = customer ? '/my-orders' : null;
  const displayPhone = customer?.phone
    ? `+91 ${customer.phone.replace(/\D/g, '').slice(-10)}`
    : (customer?.email ?? '');

  useEffect(() => {
    if (!mobileOpen) return;

    const scrollY = window.scrollY;
    const body = document.body;
    const html = document.documentElement;
    const previous = {
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      bodyOverscroll: body.style.overscrollBehavior,
      htmlOverflow: html.style.overflow,
    };

    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    body.style.overscrollBehavior = 'none';
    html.style.overflow = 'hidden';

    const preventTouchScroll = (event: TouchEvent) => {
      // Allow touches inside the sidebar; block background page scroll.
      const sidebar = document.querySelector('[data-mobile-sidebar]');
      if (sidebar && event.target instanceof Node && sidebar.contains(event.target)) {
        return;
      }
      event.preventDefault();
    };
    document.addEventListener('touchmove', preventTouchScroll, { passive: false });

    return () => {
      body.style.overflow = previous.bodyOverflow;
      body.style.position = previous.bodyPosition;
      body.style.top = previous.bodyTop;
      body.style.width = previous.bodyWidth;
      body.style.overscrollBehavior = previous.bodyOverscroll;
      html.style.overflow = previous.htmlOverflow;
      document.removeEventListener('touchmove', preventTouchScroll);
      window.scrollTo(0, scrollY);
    };
  }, [mobileOpen]);

  const showAnnouncement =
    pathname === '/' &&
    (settings?.announcement_bar_enabled === undefined ||
      settings?.announcement_bar_enabled === true ||
      String(settings?.announcement_bar_enabled) === 'true');
  const announcementMain =
    settings?.announcement_bar_text || 'FREE SHIPPING on Orders Above Rs. 1999';
  const announcementSecondary = settings?.announcement_bar_secondary_text || '';

  if (pathname.startsWith('/admin') || pathname.startsWith('/store')) return null;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href.startsWith('/#')) return false;
    const path = href.split('?')[0];
    return pathname.startsWith(path) && path !== '/';
  };

  const handleNavClick = (event: ReactMouseEvent<HTMLAnchorElement>, href: string) => {
    if (href !== '/#new-arrivals') return;
    if (pathname !== '/') return;
    event.preventDefault();
    closeMobileMenu();
    window.requestAnimationFrame(() => {
      document.getElementById('new-arrivals')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  return (
    <header className="sticky top-0 z-50 w-full max-w-full">
      {/* Announcement bar — auto scrolling marquee */}
      {showAnnouncement && (
        <div
          className="announcement-marquee-container bg-charcoal-dark text-xs tracking-wide text-white sm:text-sm py-2"
          style={settings?.announcement_bar_bg_color ? { backgroundColor: settings.announcement_bar_bg_color } : undefined}
        >
          <div className="announcement-marquee-content flex gap-x-16">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex shrink-0 items-center gap-x-4 whitespace-nowrap">
                <span>{announcementMain}</span>
                {announcementSecondary?.trim() ? (
                  <>
                    <span className="text-white/50" aria-hidden>
                      |
                    </span>
                    <span>{announcementSecondary}</span>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main nav */}
      <div className="relative z-50 border-b border-ink/5 bg-cream/90 backdrop-blur-xl">
        <nav
          className="mx-auto grid min-h-[4rem] max-w-[90rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 sm:min-h-[4.5rem] sm:gap-4 sm:px-6 lg:px-8 xl:gap-6 xl:px-10"
          aria-label="Main navigation"
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="shrink-0 text-charcoal lg:hidden"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <BrandLogo variant="navbar" priority onNavigate={closeMobileMenu} />
          </div>

          {/* Desktop nav — center (can shrink; secondary links from xl) */}
          <ul className="hidden min-w-0 items-center justify-center gap-4 lg:flex xl:gap-6">
            {navLinks.map((link) => (
              <li
                key={link.label}
                className={cn(
                  'relative shrink-0',
                  (link.label === 'About Us' || link.label === 'Contact') && 'hidden xl:block',
                )}
              >
                <Link
                  href={link.href}
                  prefetch
                  onClick={(event) => handleNavClick(event, link.href)}
                  className={cn(
                    'relative flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:text-gold-dark',
                    isActive(link.href) ? 'bg-ink text-white hover:text-white' : 'text-charcoal',
                  )}
                >
                  {link.label}
                  {link.hasDropdown && <ChevronDown className="h-3 w-3 opacity-60" />}
                </Link>
              </li>
            ))}
          </ul>

          {/* Actions — right */}
          <div className="flex min-w-0 items-center justify-end gap-8.5 sm:gap-3">
            <NavbarSearch onNavigate={closeMobileMenu} />

            {/* Desktop profile / login anchor */}
            <div
              id="customer-login-anchor"
              className="relative z-[60] hidden sm:block"
              ref={profileRef}
            >
              {authLoading && !customer ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-md bg-gold/5 px-1.5 py-1 text-gold-dark/50"
                  aria-hidden
                >
                  <UserRound className="h-7 w-7" strokeWidth={1.5} />
                </span>
              ) : customer ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((open) => !open)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-gold/5 px-1.5 py-1 text-gold-dark transition-colors hover:text-gold-dark"
                    aria-haspopup="menu"
                    aria-expanded={profileOpen}
                    aria-label="Account menu"
                  >
                    <UserRound className="h-7 w-7" strokeWidth={1.5} />
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform',
                        profileOpen && 'rotate-180',
                      )}
                    />
                  </button>

                  {profileOpen ? (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-[70] mt-2 w-56 rounded-lg border border-beige bg-white shadow-lg"
                    >
                      <div className="border-b border-beige px-4 py-3">
                        <p className="text-sm font-medium text-charcoal">Hello</p>
                        <p className="mt-0.5 text-xs text-brown-light">{displayPhone}</p>
                      </div>
                      <div className="py-1">
                        <Link
                          href="/my-orders"
                          prefetch
                          role="menuitem"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal transition-colors hover:bg-beige/40"
                        >
                          <Package className="h-4 w-4 text-gold-dark" strokeWidth={1.75} />
                          Orders
                        </Link>
                        <Link
                          href="/liked"
                          prefetch
                          role="menuitem"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-charcoal transition-colors hover:bg-beige/40"
                        >
                          <span className="inline-flex items-center gap-3">
                            <Heart className="h-4 w-4 text-gold-dark" strokeWidth={1.75} />
                            Saved
                          </span>
                          {likedHydrated && likedCount > 0 ? (
                            <span className="text-xs text-brown-light">{likedCount}</span>
                          ) : null}
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileOpen(false);
                            openChangePassword();
                          }}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-charcoal transition-colors hover:bg-beige/40"
                        >
                          <KeyRound className="h-4 w-4 text-gold-dark" strokeWidth={1.75} />
                          Change password
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={askLogout}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-charcoal transition-colors hover:bg-beige/40"
                        >
                          <LogOut className="h-4 w-4 text-gold-dark" strokeWidth={1.75} />
                          Logout
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openLogin()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-gold/5 px-1.5 py-1 text-gold-dark transition-colors hover:text-gold-dark"
                  aria-label="Login"
                >
                  <UserRound className="h-7 w-7" strokeWidth={1.5} />
                  <span className="text-sm font-medium">Sign in</span>
                </button>
              )}
            </div>

            <Link
              href="/checkout"
              prefetch
              onClick={closeMobileMenu}
              className="group relative text-gold-dark transition-colors hover:text-gold-dark"
              aria-label={
                displayCount != null && displayCount > 0
                  ? `Cart with ${displayCount} items`
                  : 'Cart'
              }
            >
              <ShoppingCart className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.5} aria-hidden />
              {displayCount != null && displayCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold-dark text-[0.6rem] font-semibold text-white ring-2 ring-cream">
                  {displayCount}
                </span>
              )}
            </Link>
          </div>
        </nav>
      </div>

      {/* Mobile sidebar */}
      {mobileOpen ? (
        <div className="lg:hidden">
          <button
            type="button"
            className="fixed inset-0 z-[60] touch-none bg-charcoal/40 overscroll-none"
            aria-label="Close menu"
            onClick={closeMobileMenu}
          />
          <aside
            data-mobile-sidebar
            className="fixed inset-y-0 left-0 z-[70] flex w-[49.7%] max-w-[11.8rem] flex-col overflow-hidden overscroll-none bg-cream shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div className="flex items-center justify-between border-b border-gold/10 px-4 py-4">
              <BrandLogo variant="navbar" onNavigate={closeMobileMenu} />
              <button
                type="button"
                onClick={closeMobileMenu}
                className="rounded-md p-1.5 text-charcoal"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-hidden px-3 py-3">
              <ul className="space-y-0.5">
                {mobileNavLinks.map((link) => {
                  const Icon = link.icon;
                  return (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        prefetch
                        onClick={(event) => {
                          handleNavClick(event, link.href);
                          if (link.href !== '/#new-arrivals' || pathname !== '/') {
                            closeMobileMenu();
                          }
                        }}
                        className={cn(
                          'flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium',
                          isActive(link.href) ? 'bg-ink text-white' : 'text-charcoal',
                        )}
                      >
                        <Icon className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                        {link.label}
                      </Link>
                    </li>
                  );
                })}
                <li>
                  {ordersHref ? (
                    <Link
                      href={ordersHref}
                      prefetch
                      onClick={closeMobileMenu}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium',
                        pathname === '/my-orders' ? 'bg-ink text-white' : 'text-charcoal',
                      )}
                    >
                      <Package className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                      Orders
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileMenu();
                        openLogin({ next: '/my-orders' });
                      }}
                      className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-left text-sm font-medium text-charcoal"
                    >
                      <Package className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                      Orders
                    </button>
                  )}
                </li>
                <li>
                  <Link
                    href="/liked"
                    prefetch
                    onClick={closeMobileMenu}
                    className={cn(
                      'flex items-center justify-between rounded-md px-3 py-3 text-sm font-medium',
                      pathname === '/liked' ? 'bg-ink text-white' : 'text-charcoal',
                    )}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Heart className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                      Saved
                    </span>
                    {likedHydrated && likedCount > 0 ? (
                      <span className="text-xs font-semibold text-gold-dark">{likedCount}</span>
                    ) : null}
                  </Link>
                </li>
              </ul>
            </nav>

            <div className="px-3 pb-3 pt-1">
              {authLoading && !customer ? (
                <span className="flex items-center justify-center gap-2 rounded-md bg-gold/40 px-3 py-3 text-sm font-medium text-white/80">
                  <UserRound className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                  …
                </span>
              ) : customer ? (
                <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    openChangePassword();
                  }}
                  className="flex w-full items-center justify-center gap-1 rounded-md border border-beige bg-white px-1.5 py-1.5 font-medium text-charcoal"
                >
                  <KeyRound className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                  <span className="text-[11px] leading-none">Change password</span>
                </button>
                <button
                  type="button"
                  onClick={askLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-gold-dark px-3 py-3 text-sm font-medium text-white transition-colors hover:bg-ink"
                >
                  <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  Sign out
                </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    openLogin();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-gold-dark px-3 py-3 text-sm font-medium text-white transition-colors hover:bg-ink"
                >
                  <UserRound className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
                  Sign in
                </button>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="max-w-sm border-beige bg-cream p-6">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-charcoal">Logout?</DialogTitle>
            <DialogDescription className="text-sm text-brown-light">
              Do you want to leave this account?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 flex-row gap-3 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="flex-1 sm:flex-none"
              disabled={loggingOut}
              onClick={() => setLogoutOpen(false)}
            >
              Stay
            </Button>
            <Button
              type="button"
              variant="gold"
              className="flex-1 sm:flex-none"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
            >
              {loggingOut ? 'Please wait…' : 'Yes, logout'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
