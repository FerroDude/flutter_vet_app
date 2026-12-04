/**
 * Chat fills the viewport inside AppLayout — full-bleed below lg (negative
 * margins cancel the main padding; rounded card becomes edge-to-edge).
 * Mobile height = viewport minus the real top-bar and bottom-nav heights,
 * which AppLayout publishes as --app-topbar-h/--app-bottomnav-h (the nav
 * grows with env(safe-area-inset-bottom)). Desktop: main py-10 (5rem).
 */
export const CHAT_PAGE_HEIGHT =
  '-mx-4 -mt-6 -mb-28 flex h-[calc(100dvh-var(--app-topbar-h,3.875rem)-var(--app-bottomnav-h,4.25rem))] min-h-[22rem] flex-col sm:-mx-6 lg:mx-0 lg:my-0 lg:h-[calc(100dvh-5rem)]';
