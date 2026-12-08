const shutterMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shutterRoot = document.documentElement;
const shutterKey = "lelamika:preview:shutter";
const previewRoot = new URL("./", location.href);

// Pages the transition runs between.
const previewPages = new Set([
  "", "index.html", "portfolio.html", "o-lelamika.html", "kontakt.html",
  "kobiecosc.html", "historie-milosne.html", "historie-rodzinne.html", "portrety-intymne.html"
]);

// The aperture is a signature, not a toll: it blinks on the first page change of a
// visit and when a collection opens, never while someone is clicking quickly.
// Every other page change is instant and the new page simply comes into focus.
const galleryPages = new Set([
  "kobiecosc.html", "historie-milosne.html", "historie-rodzinne.html", "portrety-intymne.html"
]);
const lastKey = "lelamika:preview:last";
const blinkedKey = "lelamika:preview:blinked";
const QUICK_MS = 5000;

const CLOSE_MS = 200;
const OPEN_DELAY_MS = 0;
const OPEN_MS = 280;

// Iris geometry, in the 100×100 viewBox (centre 50,50, clipped to the lens).
// Blade i is the wedge between the aperture edge it owns and the extension of its
// neighbour's edge, so the seven blades tile everything outside a regular heptagon.
// r is the heptagon's inradius; at r = 0 every blade meets in the centre.
const BLADES = [...document.querySelectorAll(".shutter-blade")];
const STEP = (2 * Math.PI) / Math.max(BLADES.length, 1);
const OPEN_RADIUS = 47;          // just outside the lens
const OPEN_TWIST = -0.9;         // radians the blades swing while opening
const FAR = 320;

function irisPath(angle, r) {
  const t = Math.tan(STEP / 2);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (x, y) => `${(50 + x * cos - y * sin).toFixed(2)} ${(50 + x * sin + y * cos).toFixed(2)}`;
  const vx = -r * t, vy = -r;                                 // vertex shared with the previous blade
  const dx = Math.cos(STEP) * FAR, dy = -Math.sin(STEP) * FAR; // along the previous blade's edge
  return `M${at(vx, vy)}L${at(vx + FAR, vy)}L${at(vx + FAR + dx, vy + dy)}L${at(vx + dx, vy + dy)}Z`;
}

// amount: 0 = fully open, 1 = fully closed
function drawIris(amount) {
  const r = OPEN_RADIUS * (1 - amount);
  const twist = OPEN_TWIST * (1 - amount);
  BLADES.forEach((blade, i) => blade.setAttribute("d", irisPath(i * STEP + twist, r)));
}

const easeInOut = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 4);

let irisFrame;
function animateIris(from, to, duration, delay, ease) {
  cancelAnimationFrame(irisFrame);
  drawIris(from);
  const start = performance.now() + delay;
  const tick = (now) => {
    const x = Math.min(Math.max((now - start) / duration, 0), 1);
    drawIris(from + (to - from) * ease(x));
    if (x < 1) irisFrame = requestAnimationFrame(tick);
  };
  irisFrame = requestAnimationFrame(tick);
}

let nextPage = null;
let leaveTimer;
let revealTimer;

function pageKey(url) {
  return url.pathname.slice(previewRoot.pathname.length);
}

function previewDestination(event) {
  const link = event.target.closest?.("a[href]");
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(previewRoot.pathname)) return null;
  if (!previewPages.has(pageKey(url))) return null;
  const currentPath = location.pathname.replace(/index\.html$/, "");
  if (url.pathname.replace(/index\.html$/, "") === currentPath && url.search === location.search) return null;
  return url;
}

const warmedPages = new Set();
function preloadPage(url) {
  const page = new URL(url);
  page.hash = "";
  if (warmedPages.has(page.href)) return;
  warmedPages.add(page.href);
  const hint = document.createElement("link");
  hint.rel = "prefetch";
  hint.href = page.href;
  hint.addEventListener("error", () => {
    warmedPages.delete(page.href);
    hint.remove();
  });
  document.head.append(hint);
}

function warmDestination(event) {
  if (shutterMotion.matches) return;
  const url = previewDestination(event);
  if (url) preloadPage(url);
}

function store(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* storage may be unavailable */ }
}

function read(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function shouldBlink(url) {
  const blinked = read(blinkedKey) === "1";
  const sinceLast = Date.now() - Number(read(lastKey) || 0);
  if (blinked && sinceLast < QUICK_MS) return false;
  return !blinked || galleryPages.has(pageKey(url));
}

// Tell the next page how it was reached, so it can come into focus (and open the aperture).
function announce(url, blink) {
  store(shutterKey, JSON.stringify({ href: url.href, time: Date.now(), blink }));
  store(lastKey, String(Date.now()));
  if (blink) store(blinkedKey, "1");
}

function navigate() {
  const url = nextPage;
  nextPage = null;
  location.assign(url.href);
  // Restore interaction if a browser stops the navigation before pagehide.
  leaveTimer = setTimeout(() => shutterRoot.classList.remove("shutter-out"), 3000);
}

function finishReveal() {
  clearTimeout(revealTimer);
  shutterRoot.classList.remove("shutter-in", "focus-in");
}

function reveal(blink) {
  if (shutterMotion.matches) return;
  shutterRoot.classList.add("focus-in");
  if (blink) {
    shutterRoot.classList.add("shutter-in");
    animateIris(1, 0, OPEN_MS, OPEN_DELAY_MS, easeOut);
  }
  clearTimeout(revealTimer);
  revealTimer = setTimeout(finishReveal, 420);
}

if (shutterRoot.classList.contains("focus-in")) reveal(shutterRoot.classList.contains("shutter-in"));

document.addEventListener("pointerover", warmDestination);
document.addEventListener("focusin", warmDestination);

document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || shutterMotion.matches) return;
  const url = previewDestination(event);
  if (!url) return;
  if (nextPage || shutterRoot.classList.contains("shutter-out")) {
    event.preventDefault();
    return;
  }
  const blink = shouldBlink(url);
  announce(url, blink);
  if (!blink) return;                  // instant: the browser follows the link as usual
  event.preventDefault();
  nextPage = url;
  preloadPage(url);
  finishReveal();
  shutterRoot.classList.add("shutter-out");
  animateIris(0, 1, CLOSE_MS, 0, easeInOut);
  leaveTimer = setTimeout(navigate, CLOSE_MS + 10);
});

window.addEventListener("pagehide", () => {
  clearTimeout(leaveTimer);
  nextPage = null;
  shutterRoot.classList.remove("shutter-out");
  finishReveal();
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) reveal(false);
});

shutterMotion.addEventListener("change", () => {
  if (!shutterMotion.matches) return;
  finishReveal();
  if (nextPage) {
    clearTimeout(leaveTimer);
    shutterRoot.classList.remove("shutter-out");
    navigate();
  }
});
