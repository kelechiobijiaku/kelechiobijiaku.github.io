# Documents & Research

Public collection: https://kelechiobijiaku.com/documents/

Publisher preparation tool: https://kelechiobijiaku.com/documents/prepare/

## Add a document

1. Use a publication copy approved for public viewing. Remove private identifiers and research participant information permanently before preparing it. Export Word documents to PDF first.
2. Open the preparation tool. Choose a PDF or JPG/PNG/WebP image, enter the title, category and description, and choose a unique document address.
3. Accessible PDF page text is optional and off by default. If included, review the extracted text as well as the images: text hidden under a drawn rectangle may still be extractable. Scanned pages have no automatic OCR.
4. Prepare the copy, inspect each page and save the upload kit. The ZIP contains `assets/documents/<id>/document.json`, watermarked page images and a small front-page preview where supported. The input PDF/image is never included or uploaded by the tool.
5. Extract the ZIP. At the repository-root GitHub upload page, upload the extracted `assets` folder, preserving all subfolders, then commit to `main`. Do not upload the ZIP itself or the source PDF/Word file. GitHub requires an account with write access. Preparation alone never publishes.
6. The existing refresh workflow runs `python scripts/build_documents.py`, commits the generated reader pages and catalogue, and requests the normal GitHub Pages build. Check the workflow completes and the public document opens.

The tool is public, but processes files locally. Publication uses GitHub's existing authorization; no access token or password is stored in the website. PDF preparation loads a pinned Mozilla PDF.js distribution (6.5.438) from jsDelivr, including its worker, font and character-map resources. Public readers require no third-party PDF library.

## Replace or remove

Ask the website editor to replace a copy using its existing ID, or replace the document's image folder and manifest in GitHub, then rebuild. To withdraw a copy, remove its entire folder under `assets/documents/`; the builder removes its generated reader and sitemap entry. Previously public data may remain in Git history, browser caches or copies held by visitors.

## Reading behavior

- Categories: credentials, research, selected-work.
- Every collection card shows a clickable preview of the actual first reading page, without cropping its contents. The optional `thumbnail` object in a document manifest describes `cover.webp`, `width` and `height`; without it, the builder uses the first reading page automatically. Covers must be made from the approved public reading copy, preserving any privacy redactions and watermark.
- Public page: `/documents/<id>/`, with page number links such as `#page=12`.
- Readers provide page navigation, fit-width and zoom, optional accessible text, and a reproduction enquiry link.
- Images include a repeated watermark and a copyright footer. The viewer has no PDF download or print controls; its canvas context menu is disabled and the reading area is excluded from the page's print stylesheet.
- This discourages casual saving. It cannot prevent screenshots, image requests, browser tools or reconstruction. Do not describe it as download-proof or DRM.
- Original PDF/Word files must stay outside the public repository. The preparer publishes only derived reading copies, but rendered pages and any optional text are public.

Run `python scripts/build_documents.py` and `python -m unittest discover -s tests -p 'test_documents.py'` after collection changes. Generated catalogue: `data/documents.json`. Templates: `templates/documents/`. Preserve the existing audience, domain and hosting configuration.
