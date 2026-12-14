import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const STORAGE_KEY = 'vt-scroll';
const MAX_ENTRIES = 50;
const RESTORE_TIMEOUT_MS = 1500;

function readPositions(): Map<string, number> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    return new Map(JSON.parse(raw) as [string, number][]);
  } catch {
    return new Map();
  }
}

function writePositions(positions: Map<string, number>) {
  try {
    while (positions.size > MAX_ENTRIES) {
      const oldest = positions.keys().next().value;
      if (oldest === undefined) break;
      positions.delete(oldest);
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions]));
  } catch {
    /* storage unavailable: the in-memory map still covers this session */
  }
}

/**
 * Window scroll restoration: remembers scrollY per history entry (sessionStorage
 * survives reloads), jumps to top on push, and restores on pop — waiting up to
 * RESTORE_TIMEOUT_MS for content tall enough to reach the saved position.
 */
export function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Map<string, number>>(readPositions());
  const currentKey = useRef(location.key);
  const prevPathname = useRef(location.pathname);

  useEffect(() => {
    history.scrollRestoration = 'manual';
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        positions.current.set(currentKey.current, window.scrollY);
        writePositions(positions.current);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useLayoutEffect(() => {
    const samePathname = prevPathname.current === location.pathname;
    prevPathname.current = location.pathname;
    currentKey.current = location.key;

    if (navigationType === 'REPLACE' && samePathname) {
      // URL-param patch (search, month/day, scope): same page, keep the scroll.
      positions.current.set(location.key, window.scrollY);
      writePositions(positions.current);
      return;
    }

    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
      return;
    }

    const target = positions.current.get(location.key) ?? 0;
    if (target <= 0) return;

    let raf = 0;
    let aborted = false;
    const started = performance.now();
    const abort = () => {
      aborted = true;
      cancelAnimationFrame(raf);
    };
    const tick = () => {
      if (aborted) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target) {
        window.scrollTo(0, target);
        return;
      }
      if (performance.now() - started >= RESTORE_TIMEOUT_MS) {
        window.scrollTo(0, Math.max(0, max));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener('wheel', abort, { passive: true });
    window.addEventListener('touchstart', abort, { passive: true });
    window.addEventListener('keydown', abort);
    return () => {
      aborted = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', abort);
      window.removeEventListener('touchstart', abort);
      window.removeEventListener('keydown', abort);
    };
  }, [location.key, location.pathname, navigationType]);

  return null;
}
