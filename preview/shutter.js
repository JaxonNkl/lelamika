const shutterMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shutterRoot = document.documentElement;
const shutterKey = "lelamika:preview:shutter";
const shutterLabel = document.querySelector(".shutter-label");
const previewRoot = new URL("./", location.href);

// Pages the iris runs between, with the name shown while it is closed.
const previewPages = new Map([
  ["", "lelamika"],
  ["index.html", "lelamika"],
  ["portfolio.html", "Portfolio"],
  ["o-lelamika.html", "O lelamika"],
  ["kontakt.html", "Kontakt"],
  ["kobiecosc.html", "Kobiecość"],
  ["historie-milosne.html", "Historie miłosne"],
  ["historie-rodzinne.html", "Historie rodzinne"],
  ["portrety-intymne.html", "Portrety intymne"]
]);

const CLOSE_MS = 380;
const OPEN_DELAY_MS = 90;
const OPEN_MS = 640;

// Iris geometry, in the 100×100 viewBox (centre 50,50, sliced to cover the screen).
// Blade i is the wedge between the aperture edge it owns and the extension of its
// neighbour's edge, so the seven blades tile everything outside a regular heptagon.
// r is the heptagon's inradius; at r = 0 every blade meets in the centre.
const BLADES = [...document.querySelectorAll(".shutter-blade")];
const STEP = (2 * Math.PI) / Math.max(BLADES.length, 1);
const OPEN_RADIUS = 76;          // past the screen corners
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

function navigate() {
  const url = nextPage;
  nextPage = null;
  if (!shutterMotion.matches) {
    try {
      sessionStorage.setItem(shutterKey, JSON.stringify({ href: url.href, time: Date.now() }));
    } catch {
      // Navigation still works when tab storage is unavailable.
    }
  } else {
    shutterRoot.classList.remove("shutter-out");
  }
  location.assign(url.href);
  // Restore interaction if a browser stops the navigation before pagehide.
  leaveTimer = setTimeout(() => shutterRoot.classList.remove("shutter-out"), 3000);
}

function finishReveal() {
  clearTimeout(revealTimer);
  shutterRoot.classList.remove("shutter-in");
}

function reveal() {
  if (shutterMotion.matches) return;
  shutterRoot.classList.add("shutter-in");
  animateIris(1, 0, OPEN_MS, OPEN_DELAY_MS, easeOut);
  clearTimeout(revealTimer);
  revealTimer = setTimeout(finishReveal, OPEN_DELAY_MS + OPEN_MS + 40);
}

if (shutterRoot.classList.contains("shutter-in")) reveal();

document.addEventListener("pointerover", warmDestination);
document.addEventListener("focusin", warmDestination);

document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || shutterMotion.matches) return;
  const url = previewDestination(event);
  if (!url) return;
  event.preventDefault();
  if (nextPage || shutterRoot.classList.contains("shutter-out")) return;
  nextPage = url;
  preloadPage(url);
  finishReveal();
  if (shutterLabel) shutterLabel.textContent = previewPages.get(pageKey(url));
  shutterRoot.classList.add("shutter-out");
  animateIris(0, 1, CLOSE_MS, 0, easeInOut);
  leaveTimer = setTimeout(navigate, CLOSE_MS + 20);
});

window.addEventListener("pagehide", () => {
  clearTimeout(leaveTimer);
  nextPage = null;
  shutterRoot.classList.remove("shutter-out");
  finishReveal();
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  if (shutterLabel) shutterLabel.textContent = previewPages.get(pageKey(location)) ?? "lelamika";
  reveal();
});

shutterMotion.addEventListener("change", () => {
  if (!shutterMotion.matches) return;
  finishReveal();
  if (nextPage) {
    clearTimeout(leaveTimer);
    navigate();
  }
});
