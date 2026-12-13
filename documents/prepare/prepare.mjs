import {createZip} from "./zip.mjs";

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/";
const form = document.getElementById("prepare-document");
const title = document.getElementById("document-title");
const slug = document.getElementById("document-slug");
const progress = document.getElementById("prepare-progress");
const error = document.getElementById("prepare-error");
const button = document.getElementById("prepare-button");
const result = document.getElementById("prepare-result");
const preview = document.getElementById("prepared-preview");
const previewSelector = document.getElementById("preview-page");
let customSlug = false, previewURLs = [], previewTexts = [], zipURL;
title.addEventListener("input", () => {
  if (!customSlug) slug.value = title.value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/, "");
});
slug.addEventListener("input", () => { customSlug = slug.value !== ""; });
function showPreview(index) {
  preview.src = previewURLs[index];
  document.getElementById("preview-text").textContent = previewTexts[index] || "";
  document.getElementById("preview-text-panel").hidden = !previewTexts[index];
}
previewSelector.addEventListener("change", () => showPreview(Number(previewSelector.value)));

function lagosDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Africa/Lagos", year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
async function readingPage(draw, width, height, text = "") {
  const scale = Math.min(1600 / width, 2400 / height, 2.5);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  const bodyHeight = Math.round(height * scale);
  const footerHeight = Math.max(44, Math.round(canvas.width * .035));
  canvas.height = bodyHeight + footerHeight;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await draw(canvas, context, scale);
  context.save();
  context.beginPath(); context.rect(0, 0, canvas.width, bodyHeight); context.clip();
  context.globalAlpha = .065;
  context.fillStyle = "#102538";
  context.font = `${Math.max(16, canvas.width * .024)}px Arial`;
  context.textAlign = "center";
  context.translate(canvas.width / 2, bodyHeight / 2);
  context.rotate(-Math.PI / 7);
  for (let y = -bodyHeight; y <= bodyHeight; y += canvas.width * .28) {
    context.fillText("KELECHI OBIJIAKU · ONLINE READING COPY", 0, y);
  }
  context.restore();
  context.fillStyle = "#f3f5f7"; context.fillRect(0, bodyHeight, canvas.width, footerHeight);
  context.fillStyle = "#334c5f";
  context.font = `${Math.max(11, canvas.width * .012)}px Arial`;
  context.textAlign = "center"; context.textBaseline = "middle";
  context.fillText("© Kelechi Uzoma Obijiaku · kelechiobijiaku.com · Online reading copy", canvas.width / 2, bodyHeight + footerHeight / 2, canvas.width - 24);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .9));
  if (!blob) throw new Error("Your browser could not create the page image. Try another browser.");
  const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
  const page = {blob, width:canvas.width, height:canvas.height, extension, text:text.slice(0, 50000)};
  canvas.width = canvas.height = 0;
  return page;
}

async function convertPDF(file, includeText) {
  progress.textContent = "Loading the PDF preparation tools…";
  let pdfjs;
  try { pdfjs = await import(PDFJS + "build/pdf.min.mjs"); }
  catch { throw new Error("The PDF preparation tools could not load. Check your internet connection and try again."); }
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + "build/pdf.worker.min.mjs";
  const loading = pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()), isEvalSupported:false, enableXfa:false, cMapUrl:PDFJS + "cmaps/", cMapPacked:true, standardFontDataUrl:PDFJS + "standard_fonts/", wasmUrl:PDFJS + "wasm/"});
  let pdf;
  try {
    pdf = await loading.promise;
    if (pdf.numPages > 300) throw new Error("Please split documents longer than 300 pages into smaller volumes.");
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      progress.textContent = `Preparing page ${number} of ${pdf.numPages}…`;
      await new Promise(resolve => setTimeout(resolve, 0));
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({scale:1});
      const textContent = includeText ? await page.getTextContent() : {items:[]};
      const text = textContent.items.map(item => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("").trim();
      pages.push(await readingPage((canvas, context, scale) => page.render({canvasContext:context, canvas, viewport:page.getViewport({scale})}).promise, viewport.width, viewport.height, text));
      page.cleanup();
    }
    return pages;
  } finally {
    await loading.destroy();
  }
}

async function coverThumbnail(page) {
  const bitmap = await createImageBitmap(page.blob);
  try {
    const scale = Math.min(480 / bitmap.width, 720 / bitmap.height, 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .85));
    if (!blob || blob.type !== "image/webp") return null;
    return {blob, width:canvas.width, height:canvas.height};
  } finally {
    bitmap.close();
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  error.hidden = true; result.hidden = true;
  previewURLs.forEach(url => URL.revokeObjectURL(url)); previewURLs = [];
  if (zipURL) URL.revokeObjectURL(zipURL);
  const fields = new FormData(form);
  const file = fields.get("source");
  const metadata = Object.fromEntries(["id", "title", "category", "institution", "year", "description"].map(key => [key, String(fields.get(key) || "").trim()]));
  button.disabled = true;
  [...form.elements].forEach(element => { element.disabled = true; });
  form.setAttribute("aria-busy", "true");
  try {
    if (!file || !file.size) throw new Error("Choose a document first.");
    if (file.size > 30 * 1024 * 1024) throw new Error("Choose a file smaller than 30 MB.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(metadata.id) || metadata.id === "prepare") throw new Error("Choose a different document address using lowercase letters, numbers and hyphens.");
    progress.textContent = "Checking the document address…";
    const catalogue = await fetch("/data/documents.json", {cache:"no-cache"});
    if (!catalogue.ok) throw new Error("The document collection could not be checked. Please try again when connected.");
    if ((await catalogue.json()).documents.some(doc => doc.id === metadata.id)) throw new Error("That document address is already in use. Choose a new address, or ask your website editor to replace the existing copy.");
    let pages;
    const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...signature) === "%PDF-") {
      pages = await convertPDF(file, fields.get("includeText") === "on");
    } else if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      progress.textContent = "Preparing the certificate image…";
      const bitmap = await createImageBitmap(file, {imageOrientation:"from-image"});
      try { pages = [await readingPage((canvas, context) => context.drawImage(bitmap, 0, 0, canvas.width, canvas.height - Math.max(44, Math.round(canvas.width * .035))), bitmap.width, bitmap.height)]; }
      finally { bitmap.close(); }
    } else throw new Error("Please use a PDF, JPG, PNG or WebP file. Export Word documents to PDF first.");
    metadata.publishedDate = lagosDate();
    metadata.pages = pages.map((page, i) => ({file:`page-${String(i + 1).padStart(4, "0")}.${page.extension}`, width:page.width, height:page.height, text:page.text}));
    const folder = `assets/documents/${metadata.id}/`;
    const files = pages.map((page, i) => ({name:folder + metadata.pages[i].file, blob:page.blob}));
    const thumbnail = await coverThumbnail(pages[0]);
    if (thumbnail) {
      metadata.thumbnail = {file:"cover.webp", width:thumbnail.width, height:thumbnail.height};
      files.push({name:folder + "cover.webp", blob:thumbnail.blob});
    }
    files.push({name:folder + "document.json", blob:new Blob([JSON.stringify(metadata, null, 2) + "\n"], {type:"application/json"})});
    progress.textContent = "Packaging the reading copy…";
    const zip = await createZip(files);
    zipURL = URL.createObjectURL(zip);
    const save = document.getElementById("save-kit");
    save.href = zipURL; save.download = `${metadata.id}-upload-kit.zip`;
    previewURLs = pages.map(page => URL.createObjectURL(page.blob));
    previewTexts = pages.map(page => page.text);
    previewSelector.replaceChildren(...pages.map((_, i) => new Option(`Page ${i + 1}`, String(i))));
    showPreview(0);
    preview.alt = `Watermarked preview of ${metadata.title}`;
    document.getElementById("kit-summary").textContent = `${metadata.title} · ${pages.length} page${pages.length === 1 ? "" : "s"} · ${(zip.size / 1024 / 1024).toFixed(1)} MB upload kit`;
    document.getElementById("published-document").href = `/documents/${metadata.id}/`;
    result.hidden = false;
    progress.textContent = "Your reading copy is ready to review. It has not been published.";
    result.scrollIntoView({behavior:"smooth", block:"start"});
  } catch (failure) {
    error.textContent = failure.name === "PasswordException" ? "This PDF is password protected. Choose an unprotected publication copy." : failure.message || "The document could not be prepared. Please try a different PDF or image.";
    error.hidden = false;
    progress.textContent = "";
  } finally {
    [...form.elements].forEach(element => { element.disabled = false; });
    form.setAttribute("aria-busy", "false");
  }
});
