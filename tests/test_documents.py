"""Check public reading copies and the boundary between source files and published pages."""
import base64
import importlib.util
import json
import shutil
import tempfile
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_documents", SITE / "scripts/build_documents.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
WEBP = base64.b64decode("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vz0AAA=")


class ReadingCollectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copytree(SITE / "templates/documents", self.root / "templates/documents")
        for folder in ("data", "assets/documents", "documents/prepare"):
            (self.root / folder).mkdir(parents=True)
        (self.root / "documents/prepare/index.html").write_text("Publisher tools")
        (self.root / "sitemap.xml").write_text('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://kelechiobijiaku.com/research.html</loc></url></urlset>')

    def document(self, **changes):
        item = {"id": "research-copy", "title": 'Research <script>alert("x")</script>', "category": "research", "description": "A reading copy", "year": "2026", "institution": "University", "publishedDate": "2026-12-12", "pages": [{"file": "page-0001.png", "width": 1, "height": 1, "text": "Page text"}]}
        item.update(changes)
        folder = self.root / "assets/documents/research-copy"
        folder.mkdir(exist_ok=True)
        (folder / "page-0001.png").write_bytes(PNG)
        path = folder / "document.json"
        path.write_text(json.dumps(item))
        return path

    def test_empty_collection_has_no_fabricated_document_links(self):
        builder.build(self.root)
        page = (self.root / "documents/index.html").read_text()
        self.assertIn("The collection is being prepared", page)
        self.assertNotIn("Read online", page)
        self.assertEqual(json.loads((self.root / "data/documents.json").read_text()), {"documents": []})

    def test_publish_and_withdraw_copy_preserves_other_pages(self):
        path = self.document()
        builder.build(self.root)
        reader = self.root / "documents/research-copy/index.html"
        page = reader.read_text()
        self.assertIn("&lt;script&gt;", page)
        self.assertNotIn('<script>alert("x")</script>', page)
        self.assertNotIn(" download", page)
        self.assertNotIn(".pdf", page)
        self.assertIn("Accessible text", page)
        self.assertIn("/documents/research-copy/", (self.root / "sitemap.xml").read_text())
        path.unlink()
        builder.build(self.root)
        self.assertFalse(reader.exists())
        self.assertTrue((self.root / "documents/prepare/index.html").exists())
        sitemap = (self.root / "sitemap.xml").read_text()
        self.assertNotIn("/documents/research-copy/", sitemap)
        self.assertIn("/research.html", sitemap)
        self.assertEqual(sitemap.count("<loc>https://kelechiobijiaku.com/documents/</loc>"), 1)

    def test_source_pdf_cannot_be_treated_as_a_reading_copy(self):
        path = self.document()
        (path.parent / "original.pdf").write_bytes(b"%PDF-secret")
        with self.assertRaisesRegex(ValueError, "Unexpected file"):
            builder.read_document(path, self.root)

    def test_preview_uses_public_reading_page_with_optional_small_cover(self):
        path = self.document()
        builder.build(self.root)
        page = (self.root / "documents/index.html").read_text()
        self.assertIn('src="/assets/documents/research-copy/page-0001.png"', page)
        self.assertIn('class="doc-cover" href="/documents/research-copy/"', page)
        raw = json.loads(path.read_text())
        raw['thumbnail'] = {'file':'cover.webp', 'width':1, 'height':1}
        path.write_text(json.dumps(raw))
        (path.parent / 'cover.webp').write_bytes(WEBP)
        builder.build(self.root)
        page = (self.root / "documents/index.html").read_text()
        self.assertIn('src="/assets/documents/research-copy/cover.webp"', page)
        self.assertNotIn('.pdf', page)

    def test_preview_cannot_point_to_original_or_outside_file(self):
        for filename in ('original.pdf', '../cover.webp', 'https://example.org/cover.webp'):
            path = self.document(thumbnail={'file':filename, 'width':1, 'height':1})
            with self.assertRaisesRegex(ValueError, 'prepared cover'):
                builder.read_document(path, self.root)

    def test_page_paths_cannot_escape_the_document_folder(self):
        path = self.document(pages=[{"file": "../private.png", "width": 1, "height": 1}])
        with self.assertRaises(ValueError):
            builder.read_document(path, self.root)

    def test_missing_page_and_renamed_pdf_fail_the_build(self):
        path = self.document()
        (path.parent / "page-0001.png").unlink()
        with self.assertRaisesRegex(ValueError, "Missing page"):
            builder.read_document(path, self.root)
        (path.parent / "page-0001.png").write_bytes(b"%PDF-not-an-image")
        with self.assertRaisesRegex(ValueError, "Not a supported"):
            builder.read_document(path, self.root)


if __name__ == "__main__":
    unittest.main()
