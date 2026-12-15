#!/usr/bin/env python3
"""Build the public reading collection from page images, never original documents."""
import html
import json
import re
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://kelechiobijiaku.com"
CATEGORIES = {"credentials": "Credentials", "research": "Research", "selected-work": "Selected work"}
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")
IMAGE = re.compile(r"page-\d{4}\.(webp|jpg|png)\Z")
HEADER = '''<header class="top"><a class="logo" href="/">Kelechi Obijiaku, MCIPS</a><button class="menu" aria-label="Toggle navigation" aria-expanded="false" aria-controls="nav">Menu ☰</button><nav id="nav" aria-label="Main navigation"><a href="/">Home</a><a href="/research.html">Research</a><a href="/documents/" aria-current="page">Documents &amp; Research</a><a href="/procure2save/">Procure2save</a><a href="/speaking.html">Speaking &amp; Events</a><a href="/#contact">Contact</a></nav></header>'''


def esc(value):
    return html.escape(str(value), quote=True)


def text_field(item, key, required=False, maximum=2000):
    value = item.get(key, "")
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()):
        raise ValueError(f"Invalid {key}")
    return value.strip()


def read_document(path, root=ROOT):
    raw = json.loads(path.read_text(encoding="utf-8"))
    ident = raw.get("id", "")
    if not isinstance(ident, str) or len(ident) > 100 or not SLUG.fullmatch(ident) or ident == "prepare" or path.parent.name != ident:
        raise ValueError(f"Invalid document ID: {path}")
    if raw.get("category") not in CATEGORIES:
        raise ValueError(f"Invalid category: {path}")
    pages = raw.get("pages")
    if not isinstance(pages, list) or not 1 <= len(pages) <= 300:
        raise ValueError(f"Expected 1–300 page images: {path}")
    thumbnail = raw.get("thumbnail")
    if thumbnail is not None and (not isinstance(thumbnail, dict) or thumbnail.get("file") != "cover.webp"):
        raise ValueError("Thumbnail must be a prepared cover.webp image")
    # Reject a source PDF/Word file even if someone accidentally drops it alongside the kit.
    allowed_files = {"document.json"} | {p.get("file", "") for p in pages if isinstance(p, dict)}
    if thumbnail is not None:
        allowed_files.add("cover.webp")
    for entry in path.parent.iterdir():
        if entry.name not in allowed_files:
            raise ValueError(f"Unexpected file in reading copy: {entry.name}. Publish page images only.")
    result = {"id": ident, "title": text_field(raw, "title", True, 240), "category": raw["category"],
              "description": text_field(raw, "description", True),
              "institution": text_field(raw, "institution", maximum=200),
              "year": text_field(raw, "year", maximum=4),
              "author": "Kelechi Uzoma Obijiaku", "url": f"/documents/{ident}/", "pages": []}
    if result["year"] and not re.fullmatch(r"(?:19|20)\d{2}", result["year"]):
        raise ValueError("Year must be four digits")
    published = text_field(raw, "publishedDate", True, 10)
    result["publishedDate"] = date.fromisoformat(published).isoformat()
    for number, page in enumerate(pages, 1):
        filename = page.get("file", "")
        if not isinstance(filename, str) or not IMAGE.fullmatch(filename) or filename.split(".")[0] != f"page-{number:04d}":
            raise ValueError(f"Invalid page file: {filename}")
        width, height = page.get("width"), page.get("height")
        if any(type(n) is not int or not 1 <= n <= 10000 for n in (width, height)):
            raise ValueError("Invalid page dimensions")
        image_path = path.parent / filename
        if not image_path.is_file() or not image_path.stat().st_size:
            raise ValueError(f"Missing page image: {image_path}")
        signature = image_path.read_bytes()[:12]
        if not (signature.startswith(b"\x89PNG\r\n\x1a\n") or signature.startswith(b"\xff\xd8\xff") or
                (signature.startswith(b"RIFF") and signature[8:12] == b"WEBP")):
            raise ValueError(f"Not a supported page image: {filename}")
        result["pages"].append({"src": f"/assets/documents/{ident}/{filename}", "width": width, "height": height,
                                "text": text_field(page, "text", maximum=50000)})
    if thumbnail is not None:
        width, height = thumbnail.get("width"), thumbnail.get("height")
        if any(type(n) is not int or not 1 <= n <= 10000 for n in (width, height)):
            raise ValueError("Invalid thumbnail dimensions")
        cover_path = path.parent / "cover.webp"
        signature = cover_path.read_bytes()[:12] if cover_path.is_file() else b""
        if not (signature.startswith(b"RIFF") and signature[8:12] == b"WEBP"):
            raise ValueError("Thumbnail is missing or is not a WebP image")
        result["thumbnail"] = {"src": f"/assets/documents/{ident}/cover.webp", "width": width, "height": height}
    else:
        result["thumbnail"] = {key: result["pages"][0][key] for key in ("src", "width", "height")}
    return result


def fill(template, values):
    for key, value in values.items():
        template = template.replace("{{" + key + "}}", value)
    return template


def build(root=ROOT):
    documents = [read_document(p, root) for p in sorted((root / "assets/documents").glob("*/document.json"))]
    documents.sort(key=lambda d: (d["publishedDate"], d["title"]), reverse=True)
    cards = []
    reader_template = (root / "templates/documents/reader.html").read_text()
    for doc in documents:
        category = CATEGORIES[doc["category"]]
        meta = " · ".join(filter(None, [doc["institution"], doc["year"], f'{len(doc["pages"])} page' + ("s" if len(doc["pages"]) != 1 else "")]))
        search = " ".join([doc["title"], doc["description"], doc["institution"], category, doc["year"]])
        cover = doc["thumbnail"]
        cards.append(f'''<article class="doc-card" data-document-category="{esc(doc['category'])}" data-document-search="{esc(search)}"><a class="doc-cover" href="{doc['url']}" aria-label="Read {esc(doc['title'])}"><img src="{esc(cover['src'])}" alt="Front page of {esc(doc['title'])}" width="{cover['width']}" height="{cover['height']}" loading="lazy" decoding="async"></a><div class="doc-card-body"><p class="doc-eyebrow">{esc(category)}</p><h3><a href="{doc['url']}">{esc(doc['title'])}</a></h3><p class="doc-card-meta">{esc(meta)}</p><p>{esc(doc['description'])}</p><a class="doc-read-link" href="{doc['url']}">Read online<span class="doc-link-title" hidden>: {esc(doc['title'])}</span></a></div></article>''')
        output = root / "documents" / doc["id"] / "index.html"
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(fill(reader_template, {"HEADER": HEADER, "ID": doc["id"], "TITLE": esc(doc["title"]), "DESCRIPTION": esc(doc["description"]), "CATEGORY": esc(category), "META": esc("Kelechi Uzoma Obijiaku · " + meta)}))
    empty = "" if documents else '''<div class="doc-empty"><h3>The collection is being prepared.</h3><p>Selected certificates, theses and professional work will appear here as reading copies are added.</p><div class="doc-empty-categories" aria-label="Collection categories"><span>Credentials</span><span>Research</span><span>Selected work</span></div><p>In the meantime, <a href="/research.html">explore the research interests</a> or <a href="/procure2save/">read Procure2save</a>.</p></div>'''
    template = (root / "templates/documents/index.html").read_text()
    (root / "documents").mkdir(exist_ok=True)
    (root / "documents/index.html").write_text(fill(template, {"HEADER": HEADER, "COUNT": f"{len(documents)} document" + ("s" if len(documents) != 1 else ""), "CARDS": "\n".join(cards), "EMPTY": empty}))
    # Membership is confirmed; its certificate and badge are not yet reading copies.
    membership = root / "documents/mcips-professional-membership/index.html"
    membership.parent.mkdir(parents=True, exist_ok=True)
    membership.write_text(fill((root / "templates/documents/membership.html").read_text(), {"HEADER": HEADER}))
    (root / "data/documents.json").write_text(json.dumps({"documents": documents}, ensure_ascii=False, indent=2) + "\n")
    # Remove generated reader pages for withdrawn documents, preserving the upload preparation tool.
    current = {d["id"] for d in documents}
    for path in (root / "documents").glob("*/index.html"):
        if path.parent.name != "prepare" and path.parent.name not in current and 'data-document-id=' in path.read_text():
            path.unlink()
    sitemap_path = root / "sitemap.xml"
    sitemap = sitemap_path.read_text()
    sitemap = re.sub(r"\s*<url>\s*<loc>https://kelechiobijiaku\.com/documents/(?:[^<]*)</loc>.*?</url>", "", sitemap, flags=re.S)
    urls = [BASE + "/documents/", BASE + "/documents/mcips-professional-membership/"] + [BASE + d["url"] for d in documents]
    sitemap = sitemap.replace("</urlset>", "".join(f"  <url><loc>{esc(url)}</loc></url>\n" for url in urls) + "</urlset>")
    ET.fromstring(sitemap)
    sitemap_path.write_text(sitemap)
    print(f"Built document collection: {len(documents)} reading copies.")


if __name__ == "__main__":
    build()
