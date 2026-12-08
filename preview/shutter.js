const shutterMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shutterRoot = document.documentElement;
const shutterKey = "lelamika:preview:shutter";
const previewRoot = new URL("./", location.href);
const previewPages = new Set([
  "", "index.html", "portfolio.html", "o-lelamika.html", "kontakt.html",
  "kobiecosc.html", "historie-milosne.html", "historie-rodzinne.html", "portrety-intymne.html"
]);
let nextPage = null;
let leaveTimer;
let revealTimer;

function previewDestination(event) {
  const link = event.target.closest?.("a[href]");
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(previewRoot.pathname)) return null;
  if (!previewPages.has(url.pathname.slice(previewRoot.pathname.length))) return null;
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
  revealTimer = setTimeout(finishReveal, 510);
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
  shutterRoot.classList.add("shutter-out");
  leaveTimer = setTimeout(navigate, 560);
});

window.addEventListener("pagehide", () => {
  clearTimeout(leaveTimer);
  nextPage = null;
  shutterRoot.classList.remove("shutter-out");
  finishReveal();
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) reveal();
});

shutterMotion.addEventListener("change", () => {
  if (!shutterMotion.matches) return;
  finishReveal();
  if (nextPage) {
    clearTimeout(leaveTimer);
    navigate();
  }
});
