// The site's pages: trip, huddle and how it works. Each fills one screen, and one scroll moves one page.
const PAGES = ['trip', 'huddle', 'how'];
const root = document.documentElement;
const pageOf = (name) => document.querySelector(`[data-name="${name}"]`);

function mark(name) {
  root.dataset.page = name;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${name}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/** Scrolls to a page. */
export function showPage(name) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  pageOf(name).scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
}

/** One scroll, however gentle, moves one page. The rest of a trackpad's glide is ignored. */
function mountWheel() {
  let pushed = 0, last = 0, moved = 0, strength = 0;
  addEventListener('wheel', (event) => {
    const page = pageOf(root.dataset.page);
    // Pinches, sideways scrolls, cards that scroll by themselves and pages taller than the window work as usual.
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.target.closest('dialog, .chat, .pop, .suggest, .stop ul, textarea') || page.offsetHeight > innerHeight + 2) return;
    event.preventDefault();
    const now = performance.now(), size = Math.abs(event.deltaY), quiet = now - last > 160;
    const fresh = quiet || size > strength * 1.6 + 8; // a new push after the glide has faded
    last = now;
    strength = size;
    if (now - moved < 650 || (moved && !fresh && !pushed)) return;
    pushed = quiet || Math.sign(pushed) !== Math.sign(event.deltaY) ? event.deltaY : pushed + event.deltaY;
    if (Math.abs(pushed) < 12) return;
    const next = PAGES[PAGES.indexOf(root.dataset.page) + Math.sign(pushed)];
    pushed = 0;
    if (!next) return;
    moved = now;
    showPage(next);
  }, { passive: false });
}

export function mountPages() {
  mountWheel();
  for (const link of document.querySelectorAll('header a')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const name = link.hash.slice(1);
      history.replaceState(null, '', link.hash);
      showPage(name);
      document.getElementById(name).focus({ preventScroll: true });
    });
  }
  const seen = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) mark(e.target.dataset.name); }, { rootMargin: '-50% 0px -50% 0px' });
  for (const name of PAGES) seen.observe(pageOf(name));
}
