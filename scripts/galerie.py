"""Builds the photo galleries of lelamika.pl from the folders in zdjecia/.

Kamila drops photos into zdjecia/<kolekcja>/ on GitHub. This script (run by the
GitHub Action in .github/workflows/galerie.yml, or by hand with `python3 scripts/galerie.py`):

1. prepares every new photo for the web: turns it upright, converts HEIC/PNG/WebP to JPG,
   shrinks it to at most 2000 px on the longer side, strips camera data (EXIF, incl. GPS)
   and gives it a safe file name (small letters, no spaces or Polish characters);
2. rewrites the gallery on that collection's page between the galeria:start/end markers;
3. sets the collection's cover in portfolio.html between the okladka markers.

Order: a file whose name starts with "okladka" comes first and is the cover; the rest
follow in name order. An empty folder keeps the sample photos. Optional zdjecia/<kolekcja>/opisy.txt
holds descriptions, one per line: `nazwa-pliku.jpg = Opis zdjęcia`.
"""
import html, re, sys, unicodedata
from pathlib import Path
from PIL import Image, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:  # HEIC photos are skipped with a warning if the library is missing
    pillow_heif = None

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "zdjecia"
MAX_SIDE = 2000
QUALITY = 82
CREDIT = "Fot. Kamila, @lelamika"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff"}

COLLECTIONS = {
    "sensualna": dict(name="Sesja sensualna", page="portrety-intymne.html", vt="photo-intymne", crop="center 35%",
                      samples=[("intimate.jpg", "Dorosła kobieta w jedwabnym szlafroku siedzi w półcieniu"),
                               ("intimate-2.jpg", "Dorosła kobieta w kremowej jedwabnej koszuli na tle ściany w ciepłym odcieniu")]),
    "kobieca": dict(name="Sesja kobieca", page="kobiecosc.html", vt="photo-kobiecosc", crop="center 45%",
                    samples=[("womanhood.jpg", "Portret kobiety w miękkim świetle"),
                             ("womanhood-2.jpg", "Kobieta w zwiewnej bluzce przy jasnym oknie")]),
    "wizerunkowa": dict(name="Sesja wizerunkowa", page="sesja-wizerunkowa.html", vt="photo-wizerunkowa", crop="center 35%",
                        samples=[("hero.jpg", "Kobieta w kremowej lnianej bluzce spogląda przez ramię w popołudniowym świetle"),
                                 ("studio.jpg", "Miękkie światło pada na lnianą zasłonę i gałązki w wazonie")]),
    "pary": dict(name="Pary i przyjaciółki", page="historie-milosne.html", vt="photo-milosne", crop="center 72%",
                 samples=[("love.jpg", "Para tuli się na wietrznej łące"),
                          ("love-2.jpg", "Para siedzi ramię w ramię na wydmie")]),
    "rodzina": dict(name="Rodzina", page="historie-rodzinne.html", vt="photo-rodzinne", crop="center 35%",
                    samples=[("family.jpg", "Rodzina bawi się na słonecznej łące"),
                             ("family-2.jpg", "Roześmiani rodzice niosą córkę na barana")]),
}

PL = str.maketrans("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ", "acelnoszzACELNOSZZ")


def safe_name(stem):
    s = stem.translate(PL)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s or "zdjecie"


def natural_key(p):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", p.name)]


def prepare(folder):
    """Make every photo in the folder web-ready. Returns a list of what changed."""
    changes = []
    for src in sorted(folder.iterdir(), key=natural_key):
        if not src.is_file() or src.suffix.lower() not in IMAGE_EXT:
            continue
        if src.suffix.lower() in {".heic", ".heif"} and pillow_heif is None:
            print(f"! pomijam {src.name}: brak obsługi HEIC", file=sys.stderr)
            continue
        target = folder / f"{safe_name(src.stem)}.jpg"
        with Image.open(src) as im:
            ready = (src == target and im.format == "JPEG" and max(im.size) <= MAX_SIDE
                     and "exif" not in im.info and src.stat().st_size < 1_500_000)
            if ready:
                continue
            if target != src and target.exists():
                n = 2
                while (folder / f"{target.stem}-{n}.jpg").exists():
                    n += 1
                target = folder / f"{target.stem}-{n}.jpg"
            img = ImageOps.exif_transpose(im).convert("RGB")
            img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            tmp = target.with_suffix(".tmp.jpg")
            img.save(tmp, "JPEG", quality=QUALITY, optimize=True, progressive=True)
        if src != target:
            src.unlink()
        tmp.replace(target)
        changes.append(f"{src.name} -> {target.name}")
    return changes


def photos_of(folder):
    files = [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() == ".jpg"]
    files.sort(key=lambda p: (not p.name.startswith("okladka"), natural_key(p)))
    return files


def descriptions(folder):
    out = {}
    f = folder / "opisy.txt"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                out[k.strip()] = v.strip()
    return out


def gallery_html(key, cfg, photos, notes):
    esc = lambda s: html.escape(s, quote=True)
    rows = []
    if photos:
        for i, p in enumerate(photos):
            with Image.open(p) as im:
                w, h = im.size
            rel = f"./zdjecia/{key}/{p.name}"
            alt = notes.get(p.name) or f"{cfg['name']}, zdjęcie {i + 1}"
            style = f' style="view-transition-name: {cfg["vt"]}"' if i == 0 else ""
            lazy = "eager" if i < 3 else "lazy"
            rows.append(f'      <a href="{rel}" data-photo data-caption="{esc(CREDIT)}" aria-label="Powiększ zdjęcie {i + 1}">'
                        f'<img{style} src="{rel}" alt="{esc(alt)}" width="{w}" height="{h}" loading="{lazy}"></a>')
        note = "Wybierz zdjęcie, aby je powiększyć."
        grid = '<div class="album-grid many">'
    else:
        for i, (src, alt) in enumerate(cfg["samples"]):
            style = f' style="view-transition-name: {cfg["vt"]}"' if i == 0 else ""
            rows.append(f'      <a href="./{src}" data-photo aria-label="Powiększ zdjęcie {i + 1}">'
                        f'<img{style} src="./{src}" alt="{esc(alt)}" width="508" height="508"></a>')
        note = "Zdjęcia poglądowe. Wybierz zdjęcie, aby je powiększyć."
        grid = '<div class="album-grid">'
    return (f'<p class="note">{note}</p>\n      {grid}\n' + "\n".join(rows) + "\n      </div>")


def cover_html(key, cfg, photos, notes):
    esc = lambda s: html.escape(s, quote=True)
    if photos:
        p = photos[0]
        src = f"./zdjecia/{key}/{p.name}"
        alt = notes.get(p.name) or f"{cfg['name']}, okładka kolekcji"
    else:
        src, alt = f"./{cfg['samples'][0][0]}", cfg["samples"][0][1]
    return (f'<img style="view-transition-name: {cfg["vt"]}; object-position: {cfg["crop"]}" '
            f'src="{src}" alt="{esc(alt)}" loading="lazy">')


def replace_between(text, start, end, new, where):
    pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
    if not pattern.search(text):
        raise SystemExit(f"Brak znaczników {start} w {where}")
    return pattern.sub(lambda m: f"{start}\n      {new}\n      {end}", text, count=1)


def main():
    portfolio_path = ROOT / "portfolio.html"
    portfolio = portfolio_path.read_text(encoding="utf-8")
    log = []
    for key, cfg in COLLECTIONS.items():
        folder = PHOTOS / key
        folder.mkdir(parents=True, exist_ok=True)
        log += prepare(folder)
        photos, notes = photos_of(folder), descriptions(folder)
        page_path = ROOT / cfg["page"]
        page = page_path.read_text(encoding="utf-8")
        new_page = replace_between(page, "<!-- galeria:start -->", "<!-- galeria:end -->",
                                   gallery_html(key, cfg, photos, notes), cfg["page"])
        if new_page != page:
            page_path.write_text(new_page, encoding="utf-8")
            log.append(f"{cfg['page']}: {len(photos)} zdjęć")
        portfolio = replace_between(portfolio, f"<!-- okladka:{key} -->", f"<!-- /okladka:{key} -->",
                                    cover_html(key, cfg, photos, notes), "portfolio.html")
    if portfolio != portfolio_path.read_text(encoding="utf-8"):
        portfolio_path.write_text(portfolio, encoding="utf-8")
        log.append("portfolio.html: okładki")
    print("\n".join(log) if log else "Bez zmian.")


if __name__ == "__main__":
    main()
