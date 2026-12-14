"""Writes the editable texts of lelamika.pl from tresci/*.yml into the pages.

Kamila edits the texts in the Pages CMS panel (forms defined in .pages.yml), which saves
them to tresci/*.yml. This script (run by the "Galerie zdjęć" GitHub Action after
scripts/galerie.py, or by hand) renders each text block into the HTML between
<!--t:name--> and <!--/t:name--> markers. It also prepares photos chosen for the page
in zdjecia/strona (same rules as the galleries) and keeps the texts pointing at them.

In long text fields an empty line starts a new paragraph. In titles, a *fragment in stars*
becomes the italic accent; on the home page slogan it also starts the second line.
"""
import html, re, sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from galerie import prepare, COLLECTIONS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TEXTS = ROOT / "tresci"
PAGE_PHOTOS = ROOT / "zdjecia" / "strona"
PAGES = ["index.html", "portfolio.html", "o-lelamika.html", "kontakt.html"] + [c["page"] for c in COLLECTIONS.values()]


def e(s):
    return html.escape(str(s or "").strip(), quote=True)


def paragraphs(text, indent):
    parts = [p.strip() for p in re.split(r"\n\s*\n", str(text or "").strip()) if p.strip()]
    return f"\n{indent}".join(f"<p>{e(p).replace(chr(10), '<br>')}</p>" for p in parts)


def src(path):
    path = str(path or "").strip()
    if not path:
        return ""
    if path.startswith(("http://", "https://")):
        return path
    return "./" + path.lstrip("./").lstrip("/")


def rich(s):
    """Escape the text, then turn *fragments in stars* into the italic accent."""
    return re.sub(r"\*(.+?)\*", r"<em>\1</em>", e(s))


def title(text, i=0):
    return f'<span class="ln"><span style="--i:{i}">{rich(text)}</span></span>'


def hero_title(text):
    """Home page slogan: the part in stars goes on its own second line, as in the design."""
    m = re.search(r"\*(.+?)\*", str(text or ""))
    if not m:
        return title(text)
    first = str(text)[:m.start()].strip()
    second = str(text)[m.start():].strip()
    lines = ([title(first, 0)] if first else []) + [title(second, 1 if first else 0)]
    return "".join(lines)


def figure(d, cls, extra):
    if not d.get("zdjecie"):
        return ""
    cap = f'\n        <figcaption>{e(d.get("zdjecie_podpis"))}</figcaption>' if d.get("zdjecie_podpis") else ""
    attr = f' class="{cls}"' if cls else ""
    return (f'\n      <figure{attr}>\n        <img src="{e(src(d["zdjecie"]))}" alt="{e(d.get("zdjecie_opis"))}"{extra}>'
            f'{cap}\n      </figure>')


def blocks(t):
    s, o, k, c, f = t["start"], t["o-mnie"], t["kolekcje"], t["kontakt"], t["stopka"]
    hero_h1 = hero_title(s.get("tytul"))
    eyebrow = lambda v: f'<p class="eyebrow">{e(v)}</p>\n        ' if v else ""
    steps = "\n".join(f'        <li>\n          <h3>{e(x.get("tytul"))}</h3>\n          <p>{e(x.get("tekst"))}</p>\n        </li>'
                      for x in (s.get("kroki") or []))
    faq = "\n      ".join(f'<details><summary>{e(q.get("pytanie"))}</summary>{paragraphs(q.get("odpowiedz"), "")}</details>'
                           for q in (o.get("pytania") or []))
    insta = str(c.get("instagram") or "").strip().lstrip("@")
    insta_p = (f'\n          <p>Wolisz Instagram? <a class="text-link" href="https://www.instagram.com/{e(insta)}/">'
               f'Napisz do mnie na @{e(insta)}</a></p>') if insta else ""
    out = {
        "start-hero": (f'<div class="hero-copy">\n        {eyebrow(s.get("nadtytul"))}<h1 id="hero-title">{hero_h1}</h1>\n'
                       f'        {paragraphs(s.get("podtytul"), "        ")}\n'
                       f'        <div class="hero-actions"><a class="button" href="./portfolio.html">Zobacz portfolio</a>'
                       f'<a class="text-link" href="./kontakt.html">Umów sesję</a></div>\n      </div>'
                       + figure(s, "hero-image", ' fetchpriority="high"')),
        "start-sesja": (f'<div class="section-intro">\n        <p class="eyebrow">Sesja</p>\n'
                        f'        <h2 id="steps-title">{rich(s.get("sesja_tytul"))}</h2>\n'
                        f'        {paragraphs(s.get("sesja_wstep"), "        ")}\n      </div>\n'
                        f'      <ol class="steps-list">\n{steps}\n      </ol>'),
        "start-zaproszenie": (f'<div>\n          <p class="eyebrow">Kontakt</p>\n'
                              f'          <h2 id="invite-title">{rich(s.get("zaproszenie_tytul"))}</h2>\n'
                              f'          {paragraphs(s.get("zaproszenie_tekst"), "          ")}\n        </div>'),
        "o-mnie": (f'<div>\n        <p class="eyebrow">O mnie</p>\n'
                   f'        <h1 id="about-title">{title(o.get("tytul"))}</h1>\n'
                   f'        {paragraphs(o.get("tekst"), "        ")}\n'
                   f'        <a class="text-link" href="./kontakt.html">Umów sesję</a>\n      </div>'
                   + figure(o, "", ' loading="lazy"')),
        "pytania": faq,
        "kolekcje-wstep": paragraphs(k.get("wstep"), "        "),
        "okolicznosciowe": paragraphs(k.get("okolicznosciowe"), "        "),
        "kontakt": (f'<p class="eyebrow">{e(c.get("nadtytul"))}</p>\n'
                    f'          <h1 id="contact-title">{title(c.get("tytul"))}</h1>\n'
                    f'          {paragraphs(c.get("tekst"), "          ")}{insta_p}'),
        "stopka": paragraphs(f.get("tekst"), "    "),
    }
    for key in COLLECTIONS:
        out[f"opis-{key}"] = paragraphs(k.get(key), "")
    return out


def render(text, values, where):
    def sub(m):
        name = m.group(1)
        if name not in values:
            raise SystemExit(f"Nieznany blok {name} w {where}")
        return f"<!--t:{name}-->{values[name]}<!--/t:{name}-->"
    return re.sub(r"<!--t:([\w-]+)-->.*?<!--/t:\1-->", sub, text, flags=re.S)


def main():
    log = []
    # photos picked for the page: prepare them and keep the texts pointing at their new names
    PAGE_PHOTOS.mkdir(parents=True, exist_ok=True)
    renames = prepare(PAGE_PHOTOS)
    log += [f"strona: {r}" for r in renames]
    for f in TEXTS.glob("*.yml"):
        raw = original = f.read_text(encoding="utf-8")
        for r in renames:
            old, new = r.split(" -> ")
            raw = raw.replace(f"zdjecia/strona/{old}", f"zdjecia/strona/{new}")
        if raw != original:
            f.write_text(raw, encoding="utf-8")
            log.append(f"{f.name}: nowa nazwa zdjęcia")
    texts = {f.stem: (yaml.safe_load(f.read_text(encoding="utf-8")) or {}) for f in TEXTS.glob("*.yml")}
    values = blocks(texts)
    # the gallery page of each collection shows the same description as its portfolio card
    page_desc = {c["page"]: values[f"opis-{key}"] for key, c in COLLECTIONS.items()}
    for page in PAGES:
        path = ROOT / page
        old = path.read_text(encoding="utf-8")
        vals = dict(values, opis=page_desc.get(page, ""))
        new = render(old, vals, page)
        if new != old:
            path.write_text(new, encoding="utf-8")
            log.append(f"{page}: teksty")
    print("\n".join(log) if log else "Teksty bez zmian.")


if __name__ == "__main__":
    main()
