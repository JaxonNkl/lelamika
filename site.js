const menu = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#site-nav");
const compact = window.matchMedia("(max-width: 760px)");

function showMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  menu.textContent = open ? "Zamknij menu" : "Menu";
  navigation.hidden = compact.matches && !open;
}

function updateNavigation() {
  if (!compact.matches && document.activeElement === menu) {
    navigation.hidden = false;
    navigation.querySelector("a").focus();
  }
  menu.hidden = !compact.matches;
  showMenu(false);
}

updateNavigation();
compact.addEventListener("change", updateNavigation);
menu.addEventListener("click", () => showMenu(navigation.hidden));
navigation.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && compact.matches) {
    showMenu(false);
    menu.focus();
  }
});

const dialog = document.querySelector("#gallery");
const galleryImage = document.querySelector("#gallery-image");
const galleryCaption = document.querySelector("#gallery-caption");
const photos = [...document.querySelectorAll("[data-photo]")];
let photoIndex = 0;

function showPhoto(step) {
  photoIndex = (photoIndex + step + photos.length) % photos.length;
  const photo = photos[photoIndex];
  galleryImage.alt = photo.querySelector("img").alt;
  galleryImage.src = photo.href;
  galleryCaption.textContent = `${photoIndex + 1} z ${photos.length} · ${photo.dataset.caption || "Zdjęcie poglądowe"}`;
}

if (dialog && typeof dialog.showModal === "function") {
  photos.forEach((link, index) => {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      photoIndex = index;
      document.querySelector("#gallery-title").textContent = document.querySelector("#album-title").textContent;
      showPhoto(0);
      dialog.showModal();
    });
  });
  dialog.querySelectorAll("[data-step]").forEach((button) => {
    button.addEventListener("click", () => showPhoto(Number(button.dataset.step)));
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showPhoto(event.key === "ArrowLeft" ? -1 : 1);
  });
}

const inquiry = document.querySelector("#inquiry");
if (inquiry) {
  const preview = document.querySelector("#inquiry-preview");
  const collection = inquiry.elements.collection;
  const requestedCollection = new URLSearchParams(location.search).get("kolekcja");
  if ([...collection.options].some((option) => option.value === requestedCollection)) {
    collection.value = requestedCollection;
  }

  inquiry.addEventListener("submit", (event) => {
    event.preventDefault();
    const details = new FormData(inquiry);
    const heading = document.createElement("strong");
    heading.textContent = "Podgląd zapytania";
    const summary = document.createElement("p");
    const date = details.get("date");
    const place = details.get("location");
    const lines = [
      details.get("name"),
      details.get("email"),
      collection.selectedOptions[0].textContent,
      date && "Preferowany termin: " + new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date)),
      place && "Miejsce: " + place
    ];
    summary.textContent = lines.filter(Boolean).join("\n") + "\n\n" + details.get("message");
    preview.replaceChildren(heading, summary);
  });
  inquiry.addEventListener("input", () => preview.replaceChildren());
  inquiry.querySelector("button").disabled = false;
}

const instagramLink = document.createElement("a");
instagramLink.href = "https://www.instagram.com/lelamika/";
instagramLink.setAttribute("aria-label", "lelamika na Instagramie");
instagramLink.style.display = "inline-flex";
instagramLink.style.padding = ".45rem";
instagramLink.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
document.querySelector(".footer nav").append(instagramLink);
