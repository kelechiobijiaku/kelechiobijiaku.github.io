"use strict";
(() => {
  const list = document.getElementById("document-list");
  if (list) {
    const cards = [...list.querySelectorAll("[data-document-category]")];
    if (cards.length) {
      const form = document.querySelector(".doc-filters");
      const search = document.getElementById("document-search");
      const category = document.getElementById("document-category");
      const categories = new Set(["all", "credentials", "research", "selected-work"]);
      const selected = new URLSearchParams(location.search).get("category");
      if (categories.has(selected)) category.value = selected;
      const filter = () => {
        const query = search.value.trim().toLocaleLowerCase();
        let shown = 0;
        for (const card of cards) {
          card.hidden = (category.value !== "all" && card.dataset.documentCategory !== category.value) || !card.dataset.documentSearch.toLocaleLowerCase().includes(query);
          if (!card.hidden) shown++;
        }
        document.getElementById("no-document-matches").hidden = shown !== 0;
        document.querySelector(".doc-count").textContent = `${shown} of ${cards.length} document${cards.length === 1 ? "" : "s"}`;
      };
      form.hidden = false;
      form.addEventListener("submit", event => event.preventDefault());
      search.addEventListener("input", filter);
      category.addEventListener("change", filter);
      filter();
    }
  }
  const id = document.body.dataset.documentId;
  if (!id) return;
  const reader = document.querySelector(".doc-reader");
  const status = document.getElementById("reader-status");
  const canvas = document.getElementById("document-page");
  const viewport = document.querySelector(".doc-viewport");
  const previous = document.getElementById("previous-page");
  const next = document.getElementById("next-page");
  const pageNumber = document.getElementById("page-number");
  const zoom = document.getElementById("document-zoom");
  let doc, page = Math.max(1, Number(new URLSearchParams(location.hash.slice(1)).get("page")) || 1), serial = 0;
  function fit() {
    if (!doc) return;
    const p = doc.pages[page - 1];
    const padding = parseFloat(getComputedStyle(viewport).paddingLeft) + parseFloat(getComputedStyle(viewport).paddingRight);
    const width = zoom.value === "fit" ? Math.min(p.width, viewport.clientWidth - padding - 4) : p.width * Number(zoom.value) / 100;
    canvas.style.width = `${Math.max(1, width)}px`;
    canvas.style.height = `${Math.max(1, width * p.height / p.width)}px`;
  }
  async function showPage(requested) {
    page = Math.max(1, Math.min(doc.pages.length, Math.round(Number(requested) || 1)));
    const ticket = ++serial;
    canvas.hidden = true;
    reader.setAttribute("aria-busy", "true");
    pageNumber.value = page;
    previous.disabled = page === 1;
    next.disabled = page === doc.pages.length;
    status.textContent = `Loading page ${page}…`;
    const text = doc.pages[page - 1].text;
    document.getElementById("page-text").textContent = text || "";
    const textPanel = document.querySelector(".doc-page-text");
    textPanel.hidden = !text;
    textPanel.open = false;
    try {
      const img = new Image();
      img.src = doc.pages[page - 1].src;
      await img.decode();
      if (ticket !== serial) return;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      canvas.setAttribute("aria-label", `${doc.title}, page ${page} of ${doc.pages.length}. ${text ? "Accessible page text is available below the reader." : "For an accessible alternative, contact the author using the link below."}`);
      fit();
      canvas.hidden = false;
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
      status.textContent = `Page ${page} of ${doc.pages.length}`;
      history.replaceState(null, "", `#page=${page}`);
    } catch {
      if (ticket === serial) status.textContent = "This page could not be loaded. Check your connection, then choose the page again.";
    } finally {
      if (ticket === serial) reader.setAttribute("aria-busy", "false");
    }
  }
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("dragstart", event => event.preventDefault());
  previous.addEventListener("click", () => showPage(page - 1));
  next.addEventListener("click", () => showPage(page + 1));
  pageNumber.addEventListener("change", () => showPage(pageNumber.value));
  zoom.addEventListener("change", fit);
  window.addEventListener("resize", fit);
  fetch("/data/documents.json", {cache: "no-cache"}).then(response => {
    if (!response.ok) throw new Error("Collection unavailable");
    return response.json();
  }).then(data => {
    doc = data.documents.find(item => item.id === id);
    if (!doc || !doc.pages.length) throw new Error("Document not found");
    pageNumber.max = doc.pages.length;
    document.getElementById("page-total").textContent = `of ${doc.pages.length}`;
    document.querySelector(".doc-toolbar").hidden = false;
    return showPage(page);
  }).catch(() => {
    reader.setAttribute("aria-busy", "false");
    status.textContent = "This reading copy is currently unavailable. Return to All documents or contact the author for help.";
  });
})();
