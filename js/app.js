(() => {
  "use strict";

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  /* ====== State ====== */
  const state = {
    activeTab: "images",
    zipMode: "pack",
    pdfMode: "images",
    imgFormat: "webp",
    imgRotate: 0,
    pdfOrientation: "portrait",
    files: [], // { id, file, name, ext, mime, size, thumbUrl, status, statusText, resultBlob, resultName, resultExt, resultSize, error }
    nextId: 1,
    busy: false,
    cancelRequested: false,
    openedZipEntries: [],
    openedZipName: "",
    dragItemId: null,
    compareItemId: null,
    compareAfterUrl: null
  };

  const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg", "ico", "avif"]);
  const TEXT_EXTS = new Set(["txt", "md", "markdown", "html", "htm", "csv", "json", "xml", "log", "js", "css"]);

  /* ====== DOM Helpers ====== */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const dom = {
    html: document.documentElement,
    themeToggle: $("#themeToggle"),
    themeIconSun: $("#themeIconSun"),
    themeIconMoon: $("#themeIconMoon"),
    dropzone: $("#dropzone"),
    dropzoneTitle: $("#dropzoneTitle"),
    dropzoneSubtitle: $("#dropzoneSubtitle"),
    dropzoneChips: $("#dropzoneChips"),
    fileInput: $("#fileInput"),
    pickFilesBtn: $("#pickFilesBtn"),
    demoFilesBtn: $("#demoFilesBtn"),
    progressBox: $("#progressBox"),
    progressLabel: $("#progressLabel"),
    progressPercent: $("#progressPercent"),
    progressFill: $("#progressFill"),
    cancelTaskBtn: $("#cancelTaskBtn"),
    queueList: $("#queueList"),
    emptyState: $("#emptyState"),
    statCount: $("#statCount"),
    statOrigSize: $("#statOrigSize"),
    statSaved: $("#statSaved"),
    clearQueueBtn: $("#clearQueueBtn"),
    toastContainer: $("#toastContainer"),

    // Images controls
    imgQuality: $("#imgQuality"),
    imgQualityVal: $("#imgQualityVal"),
    imgQualityField: $("#imgQualityField"),
    imgQualityHint: $("#imgQualityHint"),
    imgMaxKb: $("#imgMaxKb"),
    imgMaxKbField: $("#imgMaxKbField"),
    imgWidth: $("#imgWidth"),
    imgWidthField: $("#imgWidthField"),
    imgRotateField: $("#imgRotateField"),
    icoSizeField: $("#icoSizeField"),
    icoSize: $("#icoSize"),
    imgBgField: $("#imgBgField"),
    imgBgColor: $("#imgBgColor"),
    imgBgHex: $("#imgBgHex"),
    imgConvertOnlyBtn: $("#imgConvertOnlyBtn"),
    imgConvertZipBtn: $("#imgConvertZipBtn"),

    // ZIP controls
    zipPackPanel: $("#zipPackPanel"),
    zipUnpackPanel: $("#zipUnpackPanel"),
    zipArchiveName: $("#zipArchiveName"),
    zipLevel: $("#zipLevel"),
    zipLevelVal: $("#zipLevelVal"),
    zipPackBtn: $("#zipPackBtn"),
    zipSelect: $("#zipSelect"),
    zipSearchInput: $("#zipSearchInput"),
    zipOpenBtn: $("#zipOpenBtn"),
    zipDownloadAllBtn: $("#zipDownloadAllBtn"),
    zipAddToQueueBtn: $("#zipAddToQueueBtn"),
    zipUnpackMeta: $("#zipUnpackMeta"),
    zipEntries: $("#zipEntries"),

    // PDF controls
    pdfImagesPanel: $("#pdfImagesPanel"),
    pdfMergePanel: $("#pdfMergePanel"),
    pdfPageSize: $("#pdfPageSize"),
    pdfMargin: $("#pdfMargin"),
    pdfMarginVal: $("#pdfMarginVal"),
    pdfFileName: $("#pdfFileName"),
    pdfBuildBtn: $("#pdfBuildBtn"),
    pdfMergeFileName: $("#pdfMergeFileName"),
    pdfMergeBtn: $("#pdfMergeBtn"),

    // Docs controls
    docTarget: $("#docTarget"),
    pdfRenderScale: $("#pdfRenderScale"),
    pdfRenderScaleVal: $("#pdfRenderScaleVal"),
    docConvertOnlyBtn: $("#docConvertOnlyBtn"),
    docConvertZipBtn: $("#docConvertZipBtn"),

    // Compare Modal
    compareModal: $("#compareModal"),
    compareTitle: $("#compareTitle"),
    compareMeta: $("#compareMeta"),
    compareBeforeImg: $("#compareBeforeImg"),
    compareAfterImg: $("#compareAfterImg"),
    compareBeforeWrap: $("#compareBeforeWrap"),
    compareDivider: $("#compareDivider"),
    compareSlider: $("#compareSlider"),
    compareLabelLeft: $("#compareLabelLeft"),
    compareLabelRight: $("#compareLabelRight"),
    compareCloseBtn: $("#compareCloseBtn"),
    compareDownloadBtn: $("#compareDownloadBtn")
  };

  /* ====== Utilities ====== */
  function savePref(key, value) {
    try {
      localStorage.setItem("dekovert-pref-" + key, String(value));
    } catch (e) {}
  }

  function loadPref(key, fallback) {
    try {
      const v = localStorage.getItem("dekovert-pref-" + key);
      return v !== null ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 Б";
    const units = ["Б", "КБ", "МБ", "ГБ"];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const val = bytes / Math.pow(1024, i);
    return (val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(val >= 10 ? 1 : 2)) + " " + units[i];
  }

  function getExt(filename) {
    const idx = filename.lastIndexOf(".");
    return idx > -1 ? filename.slice(idx + 1).toLowerCase() : "";
  }

  function getBaseName(filename) {
    const idx = filename.lastIndexOf(".");
    return idx > -1 ? filename.slice(0, idx) : filename;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function showToast(message, type = "info", duration = 4200) {
    const el = document.createElement("div");
    el.className = "toast " + type;
    el.innerHTML =
      '<span class="toast-dot"></span>' +
      '<div class="toast-msg">' + escapeHtml(message) + "</div>" +
      '<button class="toast-close" type="button" aria-label="Закрыть">&times;</button>';
    el.querySelector(".toast-close").addEventListener("click", () => el.remove());
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) {
        el.style.opacity = "0";
        el.style.transform = "translateX(16px)";
        el.style.transition = "all 0.2s ease";
        setTimeout(() => el.remove(), 220);
      }
    }, duration);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function setProgress(visible, label = "", current = 0, total = 1) {
    if (!visible) {
      dom.progressBox.classList.remove("visible");
      dom.progressFill.style.width = "0%";
      dom.cancelTaskBtn.disabled = false;
      dom.cancelTaskBtn.textContent = "Отменить";
      return;
    }
    const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    dom.progressBox.classList.add("visible");
    dom.progressLabel.textContent = label;
    dom.progressPercent.textContent = pct + "%";
    dom.progressFill.style.width = pct + "%";
  }

  function setBusy(flag) {
    state.busy = flag;
    if (flag) state.cancelRequested = false;
    [
      dom.imgConvertOnlyBtn,
      dom.imgConvertZipBtn,
      dom.zipPackBtn,
      dom.pdfBuildBtn,
      dom.pdfMergeBtn,
      dom.docConvertOnlyBtn,
      dom.docConvertZipBtn
    ].forEach((btn) => {
      if (btn) btn.disabled = flag;
    });
  }

  dom.cancelTaskBtn.addEventListener("click", () => {
    if (!state.busy) return;
    state.cancelRequested = true;
    dom.cancelTaskBtn.disabled = true;
    dom.cancelTaskBtn.textContent = "Остановка...";
    showToast("Остановка после текущего файла...", "warning", 2500);
  });

  function isImageItem(item) {
    return IMAGE_EXTS.has(item.ext) || (item.mime && item.mime.startsWith("image/"));
  }

  function getBadgeColor(ext) {
    if (ext === "pdf") return "#ef4444";
    if (ext === "doc" || ext === "docx") return "#2563eb";
    if (ext === "ppt" || ext === "pptx") return "#ea580c";
    if (ext === "zip" || ext === "rar" || ext === "7z") return "#7c3aed";
    if (ext === "json" || ext === "csv" || ext === "xml") return "#0891b2";
    if (TEXT_EXTS.has(ext)) return "#4f46e5";
    return "#6366f1";
  }

  function uniqueFilename(name, usedSet) {
    if (!usedSet.has(name)) {
      usedSet.add(name);
      return name;
    }
    const base = getBaseName(name);
    const ext = getExt(name);
    let n = 1;
    while (true) {
      const candidate = ext ? `${base} (${n}).${ext}` : `${base} (${n})`;
      if (!usedSet.has(candidate)) {
        usedSet.add(candidate);
        return candidate;
      }
      n++;
    }
  }

  /* ====== Theme ====== */
  function applyTheme(theme) {
    dom.html.setAttribute("data-theme", theme);
    const isLight = theme === "light";
    dom.themeIconSun.style.display = isLight ? "block" : "none";
    dom.themeIconMoon.style.display = isLight ? "none" : "block";
    try {
      localStorage.setItem("dekovert-theme", theme);
    } catch (e) {}
  }

  function initTheme() {
    let saved = "dark";
    try {
      saved = localStorage.getItem("dekovert-theme") || "dark";
    } catch (e) {}
    applyTheme(saved === "light" ? "light" : "dark");
  }

  dom.themeToggle.addEventListener("click", () => {
    const next = dom.html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });

  /* ====== Preferences Restore ====== */
  function initPrefs() {
    const savedFmt = loadPref("imgFormat", "webp");
    if (["webp", "png", "jpeg", "ico"].includes(savedFmt)) {
      state.imgFormat = savedFmt;
      $$("#imgFormatGroup .pill-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.format === savedFmt);
      });
    }

    const savedQ = Number(loadPref("imgQuality", "85"));
    if (savedQ >= 10 && savedQ <= 100) {
      dom.imgQuality.value = savedQ;
      dom.imgQualityVal.textContent = savedQ + "%";
    }

    const savedOrient = loadPref("pdfOrientation", "portrait");
    if (savedOrient === "portrait" || savedOrient === "landscape") {
      state.pdfOrientation = savedOrient;
      $$("#pdfOrientationGroup .pill-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.orient === savedOrient);
      });
    }

    const savedMargin = Number(loadPref("pdfMargin", "10"));
    if (savedMargin >= 0 && savedMargin <= 30) {
      dom.pdfMargin.value = savedMargin;
      dom.pdfMarginVal.textContent = savedMargin + " мм";
    }

    const savedZip = Number(loadPref("zipLevel", "6"));
    if (savedZip >= 0 && savedZip <= 9) {
      dom.zipLevel.value = savedZip;
      const label = savedZip === 0 ? "без сжатия" : savedZip <= 3 ? "быстро" : savedZip <= 6 ? "стандарт" : "максимум";
      dom.zipLevelVal.textContent = `${savedZip} (${label})`;
    }
  }

  /* ====== Tabs ====== */
  const TAB_META = {
    images: {
      title: "Перетащите изображения сюда или вставьте через Ctrl + V",
      subtitle: "Конвертируйте PNG, JPG, WebP, SVG в любой формат, поворачивайте, подбирайте вес до нужных КБ или создавайте favicon (.ico).",
      chips: ["PNG", "JPG", "WebP", "SVG", "BMP", "GIF", "ICO", "Ctrl + V"],
      accept: "image/*"
    },
    zip: {
      title: "Перетащите любые файлы или готовый .zip архив",
      subtitle: "Упакуйте десятки файлов в один сжатый ZIP или откройте существующий архив с поиском и выборочным скачиванием.",
      chips: ["ZIP", "PDF", "DOCX", "PPTX", "PNG", "TXT", "Любые файлы"],
      accept: ""
    },
    pdf: {
      title: "Перетащите изображения или PDF файлы",
      subtitle: "Соберите картинки в многостраничный PDF или объедините несколько PDF в один. Порядок меняется перетаскиванием в очереди.",
      chips: ["PNG", "JPG", "WebP", "SVG", "PDF", "→ PDF"],
      accept: "image/*,application/pdf,.pdf"
    },
    docs: {
      title: "Перетащите PDF, Word, картинки или текстовые файлы",
      subtitle: "Двустороннее преобразование: PDF → фото/TXT, DOCX → TXT/HTML/MD, TXT/MD → DOCX/PDF, картинки → PPTX, CSV ↔ JSON.",
      chips: ["PDF", "DOCX", "PPTX", "TXT", "MD", "HTML", "CSV", "JSON", "SVG"],
      accept: ""
    }
  };

  function switchTab(tab) {
    state.activeTab = tab;
    $$(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    ["images", "zip", "pdf", "docs"].forEach((id) => {
      const panel = $("#panel-" + id);
      if (panel) panel.classList.toggle("panel-hidden", id !== tab);
    });
    const meta = TAB_META[tab];
    dom.dropzoneTitle.textContent = meta.title;
    dom.dropzoneSubtitle.textContent = meta.subtitle;
    dom.dropzoneChips.innerHTML = meta.chips.map((c) => `<span class="format-chip">${escapeHtml(c)}</span>`).join("");
    dom.fileInput.accept = meta.accept;
    if (tab === "zip") refreshZipSelect();
  }

  $$(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  /* ====== Image Controls ====== */
  function updateImageFormatUI() {
    const fmt = state.imgFormat;
    const isIco = fmt === "ico";
    const isPng = fmt === "png";
    const isJpg = fmt === "jpeg";

    dom.icoSizeField.classList.toggle("panel-hidden", !isIco);
    dom.imgWidthField.classList.toggle("panel-hidden", isIco);
    dom.imgQualityField.classList.toggle("panel-hidden", isIco);
    dom.imgMaxKbField.classList.toggle("panel-hidden", isIco || isPng);
    dom.imgBgField.classList.toggle("panel-hidden", !isJpg);

    if (isPng) {
      dom.imgQualityHint.textContent = "PNG сжимается без потерь (ползунок не влияет на вес)";
      dom.imgQuality.disabled = true;
    } else {
      dom.imgQualityHint.textContent = "Оптимальный баланс размера и чёткости";
      dom.imgQuality.disabled = false;
    }
  }

  $$("#imgFormatGroup .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("#imgFormatGroup .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.imgFormat = btn.dataset.format;
      savePref("imgFormat", state.imgFormat);
      updateImageFormatUI();
    });
  });

  $$("#imgRotateGroup .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("#imgRotateGroup .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.imgRotate = Number(btn.dataset.rotate) || 0;
    });
  });

  $$("#widthPresets .preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      dom.imgWidth.value = chip.dataset.width || "";
    });
  });

  dom.imgQuality.addEventListener("input", () => {
    dom.imgQualityVal.textContent = dom.imgQuality.value + "%";
    savePref("imgQuality", dom.imgQuality.value);
  });

  dom.imgBgColor.addEventListener("input", () => {
    dom.imgBgHex.value = dom.imgBgColor.value.toUpperCase();
  });

  dom.imgBgHex.addEventListener("input", () => {
    const v = dom.imgBgHex.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) dom.imgBgColor.value = v;
  });

  $$(".swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      const c = sw.dataset.color;
      dom.imgBgColor.value = c;
      dom.imgBgHex.value = c.toUpperCase();
    });
  });

  /* ====== ZIP Controls ====== */
  $$("[data-zipmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("[data-zipmode]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.zipMode = btn.dataset.zipmode;
      dom.zipPackPanel.classList.toggle("panel-hidden", state.zipMode !== "pack");
      dom.zipUnpackPanel.classList.toggle("panel-hidden", state.zipMode !== "unpack");
      if (state.zipMode === "unpack") refreshZipSelect();
    });
  });

  dom.zipLevel.addEventListener("input", () => {
    const v = Number(dom.zipLevel.value);
    const label = v === 0 ? "без сжатия" : v <= 3 ? "быстро" : v <= 6 ? "стандарт" : "максимум";
    dom.zipLevelVal.textContent = `${v} (${label})`;
    savePref("zipLevel", v);
  });

  dom.zipSearchInput.addEventListener("input", renderZipEntries);

  /* ====== PDF Controls ====== */
  $$("[data-pdfmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("[data-pdfmode]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.pdfMode = btn.dataset.pdfmode;
      dom.pdfImagesPanel.classList.toggle("panel-hidden", state.pdfMode !== "images");
      dom.pdfMergePanel.classList.toggle("panel-hidden", state.pdfMode !== "merge");
    });
  });

  $$("#pdfOrientationGroup .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("#pdfOrientationGroup .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.pdfOrientation = btn.dataset.orient;
      savePref("pdfOrientation", state.pdfOrientation);
    });
  });

  dom.pdfMargin.addEventListener("input", () => {
    dom.pdfMarginVal.textContent = dom.pdfMargin.value + " мм";
    savePref("pdfMargin", dom.pdfMargin.value);
  });

  dom.pdfRenderScale.addEventListener("input", () => {
    dom.pdfRenderScaleVal.textContent = Number(dom.pdfRenderScale.value).toFixed(1) + "×";
  });

  /* ====== File Ingestion + Ctrl+V Paste ====== */
  function addFiles(fileList, sourceLabel = "Добавлено файлов") {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    let added = 0;

    for (const file of incoming) {
      const ext = getExt(file.name);
      const id = state.nextId++;
      const item = {
        id,
        file,
        name: file.name,
        ext: ext || "bin",
        mime: file.type || "",
        size: file.size,
        thumbUrl: null,
        status: "wait",
        statusText: "Ожидает",
        resultBlob: null,
        resultName: null,
        resultExt: null,
        resultSize: null,
        error: null
      };
      if (isImageItem(item)) {
        item.thumbUrl = URL.createObjectURL(file);
      }
      state.files.push(item);
      added++;
    }

    renderQueue();
    refreshZipSelect();
    showToast(`${sourceLabel}: ${added}`, "success", 2800);
  }

  window.addEventListener("paste", (e) => {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles = [];
    for (const it of items) {
      if (it.kind === "file") {
        const f = it.getAsFile();
        if (f) {
          const ext = getExt(f.name) || (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
          const named = f.name && f.name !== "image.png"
            ? f
            : new File([f], `screenshot-${Date.now()}-${pastedFiles.length + 1}.${ext}`, { type: f.type });
          pastedFiles.push(named);
        }
      }
    }
    if (pastedFiles.length) {
      e.preventDefault();
      addFiles(pastedFiles, "Вставлено из буфера");
    }
  });

  // Dropzone events
  dom.pickFilesBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    dom.fileInput.click();
  });

  dom.demoFilesBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    await loadDemoFiles();
  });

  dom.dropzone.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    dom.fileInput.click();
  });

  dom.dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dom.fileInput.click();
    }
  });

  dom.fileInput.addEventListener("change", () => {
    addFiles(dom.fileInput.files);
    dom.fileInput.value = "";
  });

  function hasDraggedFiles(e) {
    return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  }

  ["dragenter", "dragover"].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      if (!hasDraggedFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dom.dropzone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dom.dropzone.classList.remove("drag-over");
    });
  });

  dom.dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      addFiles(e.dataTransfer.files);
    }
  });

  window.addEventListener("dragover", (e) => {
    if (hasDraggedFiles(e)) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (hasDraggedFiles(e)) e.preventDefault();
  });

  /* ====== Demo Files ====== */
  async function loadDemoFiles() {
    const created = [];
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 420;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 640, 420);
    grad.addColorStop(0, "#3b82f6");
    grad.addColorStop(0.5, "#6366f1");
    grad.addColorStop(1, "#a855f7");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(40, 40, 560, 340, 48);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(510, 120, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("dekovert demo", 320, 210);
    ctx.font = "500 22px Inter, Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText("PNG с прозрачными углами", 320, 256);

    const pngBlob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    created.push(new File([pngBlob], "dekovert-banner.png", { type: "image/png" }));

    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs><rect width="256" height="256" rx="60" fill="url(#g)"/><path d="M96 80 L176 128 L96 176 Z" fill="#fff"/></svg>`;
    created.push(new File([svgStr], "sample-icon.svg", { type: "image/svg+xml" }));

    if (state.activeTab === "docs" || state.activeTab === "zip") {
      const md = `# Добро пожаловать в dekovert\n\nЭтот файл создан для демонстрации локальной конвертации.\n\n## Возможности\n- Перевод в PDF и Word (.docx)\n- Сборка картинок в презентацию PowerPoint (.pptx)\n- Упаковка и распаковка ZIP прямо в браузере\n`;
      created.push(new File([md], "zametka.md", { type: "text/markdown" }));
      const csv = `name,city,note\ndekovert,"Москва, Центр","PNG, JPG -> WebP"\nPDF Tools,"Тбилиси, Сабуртало","Merge & Export"\n`;
      created.push(new File([csv], "formats.csv", { type: "text/csv" }));
    }

    addFiles(created);
  }

  /* ====== Queue Rendering + Drag Reorder ====== */
  function renderQueue() {
    const list = dom.queueList;
    const files = state.files;
    dom.emptyState.style.display = files.length ? "none" : "block";
    dom.clearQueueBtn.disabled = files.length === 0;

    const totalOrig = files.reduce((s, f) => s + f.size, 0);
    const doneFiles = files.filter((f) => f.status === "done" && f.resultSize != null);
    const totalDoneOrig = doneFiles.reduce((s, f) => s + f.size, 0);
    const totalDoneNew = doneFiles.reduce((s, f) => s + f.resultSize, 0);

    dom.statCount.textContent = `${files.length} ${pluralFile(files.length)}`;
    dom.statOrigSize.textContent = `Исходный вес: ${formatBytes(totalOrig)}`;

    if (doneFiles.length && totalDoneOrig > 0) {
      const pct = Math.round(((totalDoneOrig - totalDoneNew) / totalDoneOrig) * 100);
      dom.statSaved.classList.remove("panel-hidden");
      dom.statSaved.textContent = pct >= 0
        ? `Итого: ${formatBytes(totalDoneNew)} (−${pct}%)`
        : `Итого: ${formatBytes(totalDoneNew)} (+${Math.abs(pct)}%)`;
    } else {
      dom.statSaved.classList.add("panel-hidden");
    }

    list.innerHTML = files.map((item) => {
      const canCompare = Boolean(item.thumbUrl && item.resultBlob && IMAGE_EXTS.has(item.resultExt));
      const thumbHtml = item.thumbUrl
        ? `<img src="${item.thumbUrl}" alt="${escapeHtml(item.name)}" />`
        : `<span class="file-type-icon" style="background:${getBadgeColor(item.ext)}">${escapeHtml(item.ext.slice(0, 4))}</span>`;

      let badgeClass = "badge-wait";
      if (item.status === "work") badgeClass = "badge-work";
      else if (item.status === "done") badgeClass = "badge-done";
      else if (item.status === "error") badgeClass = "badge-error";

      let compHtml = "";
      if (item.status === "done" && item.resultSize != null) {
        const diff = item.size > 0 ? Math.round(((item.size - item.resultSize) / item.size) * 100) : 0;
        const cls = diff >= 0 ? "saved" : "grew";
        const sign = diff >= 0 ? `−${diff}% сжатие` : `+${Math.abs(diff)}% размер`;
        compHtml = `<span class="compression-text ${cls}">${formatBytes(item.resultSize)} · ${sign}</span>`;
      } else if (item.status === "error" && item.error) {
        compHtml = `<span class="compression-text" style="color:var(--danger); max-width:240px;">${escapeHtml(item.error)}</span>`;
      }

      const arrowFormat = item.resultExt
        ? `<span>→</span><span class="badge badge-format">${escapeHtml(item.resultExt)}</span>`
        : "";

      const downloadBtn = item.resultBlob
        ? `<button type="button" class="btn btn-primary btn-sm" data-download="${item.id}">Скачать</button>`
        : "";

      return `
        <div class="file-item" draggable="true" data-id="${item.id}">
          <span class="drag-handle" title="Перетащите для изменения порядка">⋮⋮</span>
          <div class="file-thumb ${canCompare ? "clickable" : ""}" ${canCompare ? `data-compare="${item.id}" title="Сравнить До / После"` : ""}>${thumbHtml}</div>
          <div class="file-info">
            <div class="file-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
            <div class="file-meta">
              <span class="badge badge-format">${escapeHtml(item.ext)}</span>
              ${arrowFormat}
              <span>${formatBytes(item.size)}</span>
            </div>
          </div>
          <div class="file-status">
            <span class="badge ${badgeClass}">${escapeHtml(item.statusText)}</span>
            ${compHtml}
          </div>
          <div class="file-actions">
            ${downloadBtn}
            <button type="button" class="btn-remove" data-remove="${item.id}" title="Удалить файл" aria-label="Удалить ${escapeHtml(item.name)}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  function pluralFile(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "файл";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "файла";
    return "файлов";
  }

  // Queue click actions (remove / download / compare)
  dom.queueList.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove]");
    if (rm) {
      const id = Number(rm.dataset.remove);
      const idx = state.files.findIndex((f) => f.id === id);
      if (idx > -1) {
        if (state.files[idx].thumbUrl) URL.revokeObjectURL(state.files[idx].thumbUrl);
        state.files.splice(idx, 1);
        renderQueue();
        refreshZipSelect();
      }
      return;
    }
    const dl = e.target.closest("[data-download]");
    if (dl) {
      const id = Number(dl.dataset.download);
      const item = state.files.find((f) => f.id === id);
      if (item && item.resultBlob) {
        triggerDownload(item.resultBlob, item.resultName || item.name);
        showToast(`Скачивание: ${item.resultName}`, "success", 2400);
      }
      return;
    }
    const cmp = e.target.closest("[data-compare]");
    if (cmp) {
      openCompareModal(Number(cmp.dataset.compare));
    }
  });

  // Queue drag-and-drop reorder
  dom.queueList.addEventListener("dragstart", (e) => {
    const card = e.target.closest(".file-item");
    if (!card) return;
    state.dragItemId = Number(card.dataset.id);
    card.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(state.dragItemId));
  });

  dom.queueList.addEventListener("dragend", () => {
    state.dragItemId = null;
    $$(".file-item").forEach((el) => el.classList.remove("dragging", "drag-target"));
  });

  dom.queueList.addEventListener("dragover", (e) => {
    if (state.dragItemId === null) return;
    e.preventDefault();
    const target = e.target.closest(".file-item");
    $$(".file-item").forEach((el) => el.classList.remove("drag-target"));
    if (target && Number(target.dataset.id) !== state.dragItemId) {
      target.classList.add("drag-target");
    }
  });

  dom.queueList.addEventListener("drop", (e) => {
    if (state.dragItemId === null) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.target.closest(".file-item");
    if (!target) return;
    const targetId = Number(target.dataset.id);
    if (targetId === state.dragItemId) return;
    const fromIdx = state.files.findIndex((f) => f.id === state.dragItemId);
    const toIdx = state.files.findIndex((f) => f.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = state.files.splice(fromIdx, 1);
    state.files.splice(toIdx, 0, moved);
    state.dragItemId = null;
    renderQueue();
  });

  dom.clearQueueBtn.addEventListener("click", () => {
    state.files.forEach((f) => {
      if (f.thumbUrl) URL.revokeObjectURL(f.thumbUrl);
    });
    state.files = [];
    state.openedZipEntries = [];
    dom.zipEntries.innerHTML = "";
    dom.zipSearchInput.value = "";
    dom.zipUnpackMeta.textContent = "Содержимое архива ещё не открыто";
    dom.zipAddToQueueBtn.disabled = true;
    dom.zipDownloadAllBtn.disabled = true;
    renderQueue();
    refreshZipSelect();
    showToast("Список файлов очищен", "info", 2200);
  });

  /* ====== Before / After Modal ====== */
  function updateCompareSplit(pct) {
    const clamped = Math.max(0, Math.min(100, Number(pct)));
    dom.compareBeforeWrap.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
    dom.compareDivider.style.left = clamped + "%";
  }

  function openCompareModal(id) {
    const item = state.files.find((f) => f.id === id);
    if (!item || !item.thumbUrl || !item.resultBlob) return;
    if (state.compareAfterUrl) URL.revokeObjectURL(state.compareAfterUrl);
    state.compareItemId = id;
    state.compareAfterUrl = URL.createObjectURL(item.resultBlob);

    dom.compareTitle.textContent = item.name;
    const diff = item.size > 0 ? Math.round(((item.size - item.resultSize) / item.size) * 100) : 0;
    const diffText = diff >= 0 ? `−${diff}%` : `+${Math.abs(diff)}%`;
    dom.compareMeta.textContent = `${item.ext.toUpperCase()} (${formatBytes(item.size)}) → ${item.resultExt.toUpperCase()} (${formatBytes(item.resultSize)}, ${diffText})`;
    dom.compareLabelLeft.textContent = `До · ${item.ext.toUpperCase()} (${formatBytes(item.size)})`;
    dom.compareLabelRight.textContent = `После · ${item.resultExt.toUpperCase()} (${formatBytes(item.resultSize)})`;

    dom.compareBeforeImg.src = item.thumbUrl;
    dom.compareAfterImg.src = state.compareAfterUrl;
    dom.compareSlider.value = 50;
    updateCompareSplit(50);
    dom.compareModal.classList.remove("panel-hidden");
  }

  function closeCompareModal() {
    dom.compareModal.classList.add("panel-hidden");
    if (state.compareAfterUrl) {
      URL.revokeObjectURL(state.compareAfterUrl);
      state.compareAfterUrl = null;
    }
    state.compareItemId = null;
  }

  dom.compareSlider.addEventListener("input", () => updateCompareSplit(dom.compareSlider.value));
  dom.compareCloseBtn.addEventListener("click", closeCompareModal);
  dom.compareModal.addEventListener("click", (e) => {
    if (e.target === dom.compareModal) closeCompareModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !dom.compareModal.classList.contains("panel-hidden")) closeCompareModal();
  });
  dom.compareDownloadBtn.addEventListener("click", () => {
    const item = state.files.find((f) => f.id === state.compareItemId);
    if (item && item.resultBlob) {
      triggerDownload(item.resultBlob, item.resultName || item.name);
      showToast(`Скачивание: ${item.resultName}`, "success", 2200);
    }
  });

  /* ====== Image Decoding, Rotation, Target-KB & ICO Builder ====== */
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Не удалось декодировать изображение"));
      };
      img.src = url;
    });
  }

  async function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Ошибка кодирования Canvas"))),
        mime,
        quality
      );
    });
  }

  async function renderImageToCanvasBlob(file, format, quality, targetWidth, bgColor, rotateDeg = 0, maxKb = null) {
    const img = await loadImageFromFile(file);
    const natW = img.naturalWidth || img.width || 512;
    const natH = img.naturalHeight || img.height || 512;

    let drawW = natW;
    let drawH = natH;
    if (targetWidth && targetWidth > 0 && targetWidth !== natW) {
      drawW = Math.round(targetWidth);
      drawH = Math.max(1, Math.round((natH / natW) * drawW));
    }

    const swap = rotateDeg === 90 || rotateDeg === 270;
    const canvas = document.createElement("canvas");
    canvas.width = swap ? drawH : drawW;
    canvas.height = swap ? drawW : drawH;
    const ctx = canvas.getContext("2d");

    if (format === "jpeg") {
      ctx.fillStyle = bgColor || "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (rotateDeg) ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    const mime = format === "png" ? "image/png" : format === "jpeg" ? "image/jpeg" : "image/webp";
    const ext = format === "jpeg" ? "jpg" : format;

    let blob;
    if (format !== "png" && maxKb && maxKb > 0) {
      const targetBytes = maxKb * 1024;
      let lo = 0.08;
      let hi = 0.96;
      let best = await canvasToBlob(canvas, mime, hi);
      if (best.size > targetBytes) {
        best = await canvasToBlob(canvas, mime, lo);
        for (let step = 0; step < 7; step++) {
          const mid = (lo + hi) / 2;
          const candidate = await canvasToBlob(canvas, mime, mid);
          if (candidate.size <= targetBytes) {
            best = candidate;
            lo = mid;
          } else {
            hi = mid;
          }
        }
      }
      blob = best;
    } else {
      blob = await canvasToBlob(canvas, mime, format === "png" ? undefined : quality);
    }

    return { blob, ext, width: canvas.width, height: canvas.height };
  }

  async function buildIcoFromFile(file, sizeOption) {
    const img = await loadImageFromFile(file);
    const sizes = sizeOption === "multi" ? [16, 32, 48] : [Number(sizeOption) || 32];
    const pngBuffers = [];

    for (const sz of sizes) {
      const canvas = document.createElement("canvas");
      canvas.width = sz;
      canvas.height = sz;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, sz, sz);
      const natW = img.naturalWidth || img.width || sz;
      const natH = img.naturalHeight || img.height || sz;
      const scale = Math.min(sz / natW, sz / natH);
      const dw = natW * scale;
      const dh = natH * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (sz - dw) / 2, (sz - dh) / 2, dw, dh);
      const blob = await canvasToBlob(canvas, "image/png");
      const buf = new Uint8Array(await blob.arrayBuffer());
      pngBuffers.push({ size: sz, data: buf });
    }

    const headerSize = 6 + pngBuffers.length * 16;
    const totalSize = headerSize + pngBuffers.reduce((s, p) => s + p.data.length, 0);
    const out = new Uint8Array(totalSize);
    const view = new DataView(out.buffer);
    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true);
    view.setUint16(4, pngBuffers.length, true);

    let offset = headerSize;
    pngBuffers.forEach((p, idx) => {
      const entryOffset = 6 + idx * 16;
      out[entryOffset + 0] = p.size >= 256 ? 0 : p.size;
      out[entryOffset + 1] = p.size >= 256 ? 0 : p.size;
      out[entryOffset + 2] = 0;
      out[entryOffset + 3] = 0;
      view.setUint16(entryOffset + 4, 1, true);
      view.setUint16(entryOffset + 6, 32, true);
      view.setUint32(entryOffset + 8, p.data.length, true);
      view.setUint32(entryOffset + 12, offset, true);
      out.set(p.data, offset);
      offset += p.data.length;
    });

    return { blob: new Blob([out], { type: "image/x-icon" }), ext: "ico" };
  }

  /* ====== Batch Image Conversion ====== */
  async function runImageConversion(downloadZip) {
    if (!state.files.length) {
      showToast("Сначала добавьте хотя бы одно изображение в очередь", "warning");
      return;
    }
    const fmt = state.imgFormat;
    const quality = Number(dom.imgQuality.value) / 100;
    const widthVal = dom.imgWidth.value ? Number(dom.imgWidth.value) : null;
    const maxKbVal = dom.imgMaxKb.value ? Number(dom.imgMaxKb.value) : null;
    const bgColor = dom.imgBgColor.value || "#ffffff";
    const icoSize = dom.icoSize.value;
    const rotateDeg = state.imgRotate;

    setBusy(true);
    const results = [];
    let errCount = 0;
    let cancelled = false;

    for (let i = 0; i < state.files.length; i++) {
      if (state.cancelRequested) {
        cancelled = true;
        break;
      }
      const item = state.files[i];
      setProgress(true, `Конвертация: ${item.name} (${i + 1} из ${state.files.length})`, i, state.files.length);

      if (!isImageItem(item)) {
        item.status = "error";
        item.statusText = "Не поддерживается";
        item.error = "Ожидается изображение (PNG, JPG, WebP, SVG)";
        errCount++;
        renderQueue();
        continue;
      }

      item.status = "work";
      item.statusText = "В обработке...";
      item.error = null;
      renderQueue();

      try {
        const res = fmt === "ico"
          ? await buildIcoFromFile(item.file, icoSize)
          : await renderImageToCanvasBlob(item.file, fmt, quality, widthVal, bgColor, rotateDeg, maxKbVal);

        item.resultBlob = res.blob;
        item.resultExt = res.ext;
        item.resultName = `${getBaseName(item.name)}.${res.ext}`;
        item.resultSize = res.blob.size;
        item.status = "done";
        item.statusText = "Готово";
        results.push(item);
      } catch (err) {
        item.status = "error";
        item.statusText = "Ошибка";
        item.error = err.message || "Сбой конвертации";
        errCount++;
      }
      renderQueue();
    }

    setProgress(true, cancelled ? "Отменено" : "Завершено", state.files.length, state.files.length);

    if (cancelled) {
      showToast(`Обработка отменена. Успешно: ${results.length}`, "warning");
    } else if (downloadZip && results.length) {
      if (!window.JSZip) {
        showToast("Библиотека JSZip не загрузилась. Проверьте подключение к сети.", "error");
      } else {
        const zip = new JSZip();
        const used = new Set();
        results.forEach((item) => {
          zip.file(uniqueFilename(item.resultName, used), item.resultBlob);
        });
        const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
        triggerDownload(zipBlob, `dekovert-images-${fmt === "jpeg" ? "jpg" : fmt}.zip`);
        showToast(`Готово! Конвертировано: ${results.length}, скачан ZIP-архив`, "success");
      }
    } else if (results.length) {
      showToast(`Конвертировано файлов: ${results.length}${errCount ? `, ошибок: ${errCount}` : ""}`, errCount ? "warning" : "success");
    } else {
      showToast("Не удалось конвертировать ни одного файла. Проверьте форматы.", "error");
    }

    setTimeout(() => setProgress(false), 600);
    setBusy(false);
  }

  dom.imgConvertOnlyBtn.addEventListener("click", () => runImageConversion(false));
  dom.imgConvertZipBtn.addEventListener("click", () => runImageConversion(true));

  /* ====== ZIP Pack / Unpack + Search + Download All ====== */
  dom.zipPackBtn.addEventListener("click", async () => {
    if (!state.files.length) {
      showToast("Добавьте файлы в очередь, чтобы упаковать их в ZIP", "warning");
      return;
    }
    if (!window.JSZip) {
      showToast("Библиотека JSZip не загрузилась", "error");
      return;
    }
    setBusy(true);
    try {
      const zip = new JSZip();
      const used = new Set();
      state.files.forEach((item) => {
        const blobToPack = item.resultBlob || item.file;
        const nameToPack = item.resultBlob ? (item.resultName || item.name) : item.name;
        zip.file(uniqueFilename(nameToPack, used), blobToPack);
      });

      const level = Number(dom.zipLevel.value);
      let archiveName = (dom.zipArchiveName.value || "dekovert-archive.zip").trim();
      if (!archiveName.toLowerCase().endsWith(".zip")) archiveName += ".zip";

      setProgress(true, "Создание ZIP-архива...", 10, 100);
      const zipBlob = await zip.generateAsync(
        {
          type: "blob",
          compression: level === 0 ? "STORE" : "DEFLATE",
          compressionOptions: { level }
        },
        (meta) => {
          setProgress(true, `Упаковка: ${meta.currentFile || "сжатие"}`, meta.percent, 100);
        }
      );
      triggerDownload(zipBlob, archiveName);
      showToast(`Архив «${archiveName}» (${formatBytes(zipBlob.size)}) успешно создан!`, "success");
    } catch (err) {
      showToast("Ошибка при упаковке ZIP: " + err.message, "error");
    } finally {
      setTimeout(() => setProgress(false), 600);
      setBusy(false);
    }
  });

  function refreshZipSelect() {
    const zips = state.files.filter((f) => f.ext === "zip" || f.mime === "application/zip");
    const prev = dom.zipSelect.value;
    if (!zips.length) {
      dom.zipSelect.innerHTML = '<option value="">— Загрузите .zip файл выше —</option>';
      return;
    }
    dom.zipSelect.innerHTML = zips
      .map((z) => `<option value="${z.id}">${escapeHtml(z.name)} (${formatBytes(z.size)})</option>`)
      .join("");
    if (zips.some((z) => String(z.id) === prev)) {
      dom.zipSelect.value = prev;
    }
  }

  function renderZipEntries() {
    const all = state.openedZipEntries;
    if (!all.length) {
      dom.zipEntries.innerHTML = '<div class="field-hint">Архив пуст.</div>';
      return;
    }
    const query = (dom.zipSearchInput.value || "").trim().toLowerCase();
    const filtered = query
      ? all.map((en, idx) => ({ en, idx })).filter(({ en }) => en.path.toLowerCase().includes(query))
      : all.map((en, idx) => ({ en, idx }));

    dom.zipUnpackMeta.textContent = query
      ? `Найдено ${filtered.length} из ${all.length} в «${state.openedZipName}»`
      : `Файлов внутри «${state.openedZipName}»: ${all.length}`;

    if (!filtered.length) {
      dom.zipEntries.innerHTML = '<div class="field-hint">По запросу ничего не найдено.</div>';
      return;
    }
    dom.zipEntries.innerHTML = filtered
      .map(
        ({ en, idx }) => `
          <div class="zip-entry">
            <div class="zip-entry-info">
              <div class="zip-entry-name" title="${escapeHtml(en.path)}">${escapeHtml(en.path)}</div>
              <div class="zip-entry-size">${formatBytes(en.size)}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-zip-dl="${idx}">Скачать</button>
          </div>
        `
      )
      .join("");
  }

  dom.zipOpenBtn.addEventListener("click", async () => {
    const id = Number(dom.zipSelect.value);
    const item = state.files.find((f) => f.id === id);
    if (!item) {
      showToast("Сначала загрузите и выберите .zip файл", "warning");
      return;
    }
    if (!window.JSZip) {
      showToast("Библиотека JSZip не загрузилась", "error");
      return;
    }
    try {
      setProgress(true, `Чтение архива ${item.name}...`, 40, 100);
      const zip = await JSZip.loadAsync(item.file);
      const entries = [];
      for (const [path, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        const blob = await entry.async("blob");
        const cleanName = path.split("/").pop() || path;
        entries.push({ path, name: cleanName, size: blob.size, blob });
      }
      state.openedZipEntries = entries;
      state.openedZipName = item.name;
      dom.zipAddToQueueBtn.disabled = entries.length === 0;
      dom.zipDownloadAllBtn.disabled = entries.length === 0;
      renderZipEntries();
      showToast(`Архив открыт: найдено ${entries.length} ${pluralFile(entries.length)}`, "success");
    } catch (err) {
      showToast("Не удалось открыть архив (возможно, файл повреждён или защищён паролем)", "error");
    } finally {
      setTimeout(() => setProgress(false), 350);
    }
  });

  dom.zipEntries.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-zip-dl]");
    if (!btn) return;
    const entry = state.openedZipEntries[Number(btn.dataset.zipDl)];
    if (entry) {
      triggerDownload(entry.blob, entry.name);
      showToast(`Извлечено: ${entry.name}`, "success", 2200);
    }
  });

  dom.zipDownloadAllBtn.addEventListener("click", async () => {
    if (!state.openedZipEntries.length) return;
    showToast(`Начинаю скачивание файлов: ${state.openedZipEntries.length}`, "info", 2600);
    for (let i = 0; i < state.openedZipEntries.length; i++) {
      const en = state.openedZipEntries[i];
      triggerDownload(en.blob, en.name);
      if (i < state.openedZipEntries.length - 1) {
        await new Promise((r) => setTimeout(r, 180));
      }
    }
  });

  dom.zipAddToQueueBtn.addEventListener("click", () => {
    if (!state.openedZipEntries.length) return;
    const extracted = state.openedZipEntries.map((en) => new File([en.blob], en.name, { type: en.blob.type || "" }));
    addFiles(extracted, "Извлечено в очередь");
  });

  /* ====== Images to PDF & Merge PDF ====== */
  async function buildPdfFromImages() {
    const imgs = state.files.filter(isImageItem);
    if (!imgs.length) {
      showToast("Добавьте хотя бы одно изображение для сборки PDF", "warning");
      return;
    }
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast("Библиотека jsPDF не загрузилась", "error");
      return;
    }
    setBusy(true);
    try {
      const { jsPDF } = window.jspdf;
      const orient = state.pdfOrientation;
      const pageSize = dom.pdfPageSize.value;
      const margin = Number(dom.pdfMargin.value) || 0;
      let doc = null;

      for (let i = 0; i < imgs.length; i++) {
        if (state.cancelRequested) {
          showToast("Сборка PDF отменена", "warning");
          return;
        }
        const item = imgs[i];
        setProgress(true, `Добавление в PDF: ${item.name} (${i + 1}/${imgs.length})`, i, imgs.length);
        const img = await loadImageFromFile(item.file);
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;

        const canvas = document.createElement("canvas");
        canvas.width = natW;
        canvas.height = natH;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, natW, natH);
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.92);

        if (pageSize === "auto") {
          const wMm = natW * 0.26458 + margin * 2;
          const hMm = natH * 0.26458 + margin * 2;
          const pageOrient = wMm > hMm ? "landscape" : "portrait";
          if (!doc) doc = new jsPDF({ orientation: pageOrient, unit: "mm", format: [wMm, hMm] });
          else doc.addPage([wMm, hMm], pageOrient);
          doc.addImage(dataUrl, "JPEG", margin, margin, wMm - margin * 2, hMm - margin * 2);
        } else {
          if (!doc) doc = new jsPDF({ orientation: orient, unit: "mm", format: pageSize });
          else doc.addPage(pageSize, orient);
          const pw = doc.internal.pageSize.getWidth();
          const ph = doc.internal.pageSize.getHeight();
          const availW = Math.max(10, pw - margin * 2);
          const availH = Math.max(10, ph - margin * 2);
          const scale = Math.min(availW / natW, availH / natH);
          const drawW = natW * scale;
          const drawH = natH * scale;
          doc.addImage(dataUrl, "JPEG", margin + (availW - drawW) / 2, margin + (availH - drawH) / 2, drawW, drawH);
        }

        item.status = "done";
        item.statusText = "В PDF";
        renderQueue();
      }

      let pdfName = (dom.pdfFileName.value || "dekovert-document.pdf").trim();
      if (!pdfName.toLowerCase().endsWith(".pdf")) pdfName += ".pdf";
      const pdfBlob = doc.output("blob");
      triggerDownload(pdfBlob, pdfName);
      setProgress(true, "PDF готов", imgs.length, imgs.length);
      showToast(`PDF «${pdfName}» собран (${imgs.length} стр., ${formatBytes(pdfBlob.size)})`, "success");
    } catch (err) {
      showToast("Ошибка сборки PDF: " + err.message, "error");
    } finally {
      setTimeout(() => setProgress(false), 600);
      setBusy(false);
    }
  }

  async function mergePdfFiles() {
    const pdfs = state.files.filter((f) => f.ext === "pdf" || f.mime === "application/pdf");
    if (pdfs.length < 2) {
      showToast("Добавьте минимум 2 PDF-файла в очередь для объединения", "warning");
      return;
    }
    if (!window.PDFLib || !window.PDFLib.PDFDocument) {
      showToast("Библиотека pdf-lib не загрузилась. Проверьте подключение к сети.", "error");
      return;
    }
    setBusy(true);
    try {
      const mergedPdf = await window.PDFLib.PDFDocument.create();
      let totalPages = 0;
      for (let i = 0; i < pdfs.length; i++) {
        if (state.cancelRequested) {
          showToast("Объединение PDF отменено", "warning");
          return;
        }
        const item = pdfs[i];
        setProgress(true, `Объединение: ${item.name} (${i + 1}/${pdfs.length})`, i, pdfs.length);
        const bytes = await item.file.arrayBuffer();
        const srcDoc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const copied = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
        copied.forEach((p) => mergedPdf.addPage(p));
        totalPages += copied.length;
        item.status = "done";
        item.statusText = `${copied.length} стр.`;
        renderQueue();
      }
      const mergedBytes = await mergedPdf.save();
      const blob = new Blob([mergedBytes], { type: "application/pdf" });
      let outName = (dom.pdfMergeFileName.value || "dekovert-merged.pdf").trim();
      if (!outName.toLowerCase().endsWith(".pdf")) outName += ".pdf";
      triggerDownload(blob, outName);
      setProgress(true, "PDF объединён", pdfs.length, pdfs.length);
      showToast(`Объединено ${pdfs.length} PDF (${totalPages} стр., ${formatBytes(blob.size)})`, "success");
    } catch (err) {
      showToast("Ошибка объединения PDF: " + (err.message || "возможно файл зашифрован"), "error");
    } finally {
      setTimeout(() => setProgress(false), 600);
      setBusy(false);
    }
  }

  dom.pdfBuildBtn.addEventListener("click", buildPdfFromImages);
  dom.pdfMergeBtn.addEventListener("click", mergePdfFiles);

  /* ====== Document Converters (PDF / DOCX / PPTX / TXT / MD / HTML / CSV / JSON) ====== */
  async function createDocxBlob(textContent, title) {
    const zip = new JSZip();
    const paragraphs = String(textContent || "").split(/\r?\n/);
    const bodyXml = paragraphs
      .map((line) => {
        if (!line.trim()) {
          return `<w:p><w:r><w:t xml:space="preserve"></w:t></w:r></w:p>`;
        }
        const isHeading = line.startsWith("# ");
        const isSub = line.startsWith("## ");
        const cleanLine = isHeading ? line.slice(2) : isSub ? line.slice(3) : line;
        if (isHeading) {
          return `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="3730A3"/></w:rPr><w:t xml:space="preserve">${escapeXml(cleanLine)}</w:t></w:r></w:p>`;
        }
        if (isSub) {
          return `<w:p><w:pPr><w:spacing w:before="140" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="4F46E5"/></w:rPr><w:t xml:space="preserve">${escapeXml(cleanLine)}</w:t></w:r></w:p>`;
        }
        return `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(cleanLine)}</w:t></w:r></w:p>`;
      })
      .join("");

    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`
    );

    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`
    );

    zip.file(
      "docProps/core.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escapeXml(title || "dekovert document")}</dc:title>
  <dc:creator>dekovert</dc:creator>
</cp:coreProperties>`
    );

    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`
    );

    return zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
  }

  async function createPptxFromImages(imageItems) {
    const zip = new JSZip();
    const slideW = 12192000;
    const slideH = 6858000;

    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
    );

    const slideIdsXml = [];
    const presRelsXml = [
      `<Relationship Id="rIdMaster" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`
    ];
    const ctOverrides = [
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>`,
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>`,
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>`,
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>`
    ];

    for (let i = 0; i < imageItems.length; i++) {
      const item = imageItems[i];
      const n = i + 1;
      const img = await loadImageFromFile(item.file);
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;

      const canvas = document.createElement("canvas");
      canvas.width = natW;
      canvas.height = natH;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, natW, natH);
      ctx.drawImage(img, 0, 0);
      const jpgBlob = await canvasToBlob(canvas, "image/jpeg", 0.9);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      zip.file(`ppt/media/image${n}.jpg`, jpgBytes);

      const padX = 457200;
      const padY = 365760;
      const scale = Math.min((slideW - padX * 2) / natW, (slideH - padY * 2) / natH);
      const cx = Math.round(natW * scale);
      const cy = Math.round(natH * scale);
      const offX = Math.round((slideW - cx) / 2);
      const offY = Math.round((slideH - cy) / 2);

      zip.file(
        `ppt/slides/slide${n}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="0F1115"/></a:solidFill></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="2" name="Image ${n}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rIdImg${n}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`
      );

      zip.file(
        `ppt/slides/_rels/slide${n}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdImg${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${n}.jpg"/>
</Relationships>`
      );

      slideIdsXml.push(`<p:sldId id="${255 + n}" r:id="rIdSlide${n}"/>`);
      presRelsXml.push(
        `<Relationship Id="rIdSlide${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/>`
      );
      ctOverrides.push(
        `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
      );
    }

    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  ${ctOverrides.join("\n  ")}
</Types>`
    );

    zip.file(
      "ppt/presentation.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster"/></p:sldMasterIdLst>
  <p:sldIdLst>${slideIdsXml.join("")}</p:sldIdLst>
  <p:sldSz cx="${slideW}" cy="${slideH}" type="screen16x9"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
    );

    zip.file(
      "ppt/_rels/presentation.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presRelsXml.join("\n  ")}
</Relationships>`
    );

    zip.file(
      "ppt/slideMasters/slideMaster1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rIdLayout1"/></p:sldLayoutIdLst>
</p:sldMaster>`
    );

    zip.file(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
    );

    zip.file(
      "ppt/slideLayouts/slideLayout1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
    );

    zip.file(
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdMaster" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
    );

    zip.file(
      "ppt/theme/theme1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="dekovert">
  <a:themeElements>
    <a:clrScheme name="dekovert">
      <a:dk1><a:srgbClr val="0F1115"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E222B"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>
      <a:accent1><a:srgbClr val="6366F1"/></a:accent1><a:accent2><a:srgbClr val="8B5CF6"/></a:accent2>
      <a:accent3><a:srgbClr val="3B82F6"/></a:accent3><a:accent4><a:srgbClr val="A855F7"/></a:accent4>
      <a:accent5><a:srgbClr val="10B981"/></a:accent5><a:accent6><a:srgbClr val="F59E0B"/></a:accent6>
      <a:hlink><a:srgbClr val="6366F1"/></a:hlink><a:folHlink><a:srgbClr val="8B5CF6"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="dekovert">
      <a:majorFont><a:latin typeface="Calibri"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="dekovert"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
    );

    return zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    });
  }

  async function extractTextFromDocx(file) {
    const arrayBuf = await file.arrayBuffer();
    if (window.mammoth) {
      const res = await window.mammoth.extractRawText({ arrayBuffer: arrayBuf });
      return res.value || "";
    }
    const zip = await JSZip.loadAsync(arrayBuf);
    const xmlFile = zip.file("word/document.xml");
    if (!xmlFile) throw new Error("Не найден word/document.xml внутри DOCX");
    const xml = await xmlFile.async("string");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
    return paragraphs
      .map((p) => Array.from(p.getElementsByTagName("w:t")).map((t) => t.textContent).join(""))
      .join("\n");
  }

  async function extractHtmlFromDocx(file) {
    const arrayBuf = await file.arrayBuffer();
    if (window.mammoth) {
      const res = await window.mammoth.convertToHtml({ arrayBuffer: arrayBuf });
      return `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${escapeHtml(getBaseName(file.name))}</title></head><body>${res.value}</body></html>`;
    }
    const text = await extractTextFromDocx(file);
    return `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${escapeHtml(getBaseName(file.name))}</title></head><body>${text.split(/\n/).map((l) => `<p>${escapeHtml(l)}</p>`).join("\n")}</body></html>`;
  }

  async function extractTextFromPdf(file) {
    if (!window.pdfjsLib) throw new Error("PDF.js не загрузился");
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items.map((it) => it.str).join(" ");
      pages.push(`--- Страница ${i} ---\n${line}`);
    }
    return pages.join("\n\n");
  }

  async function renderPdfPagesToImages(file, format, scale) {
    if (!window.pdfjsLib) throw new Error("PDF.js не загрузился");
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const blobs = [];
    const mime = format === "png" ? "image/png" : format === "jpeg" ? "image/jpeg" : "image/webp";
    const ext = format === "jpeg" ? "jpg" : format;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await canvasToBlob(canvas, mime, format === "png" ? undefined : 0.9);
      blobs.push({ blob, ext, page: i });
    }
    return blobs;
  }

  async function textToPdfBlob(text, title) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error("jsPDF не загрузился");
    const pageW = 1240;
    const pageH = 1754;
    const margin = 88;
    const lineH = 34;
    const maxW = pageW - margin * 2;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const measureCanvas = document.createElement("canvas");
    const mCtx = measureCanvas.getContext("2d");
    mCtx.font = "22px Inter, Arial, sans-serif";

    const wrapped = [];
    const rawLines = String(text || "").split(/\r?\n/);
    for (const raw of rawLines) {
      if (!raw.trim()) {
        wrapped.push("");
        continue;
      }
      const words = raw.split(/\s+/);
      let cur = "";
      for (const w of words) {
        const test = cur ? cur + " " + w : w;
        if (mCtx.measureText(test).width > maxW && cur) {
          wrapped.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) wrapped.push(cur);
    }

    const linesPerPage = Math.floor((pageH - margin * 2 - 48) / lineH);
    const totalPages = Math.max(1, Math.ceil(wrapped.length / linesPerPage));

    for (let p = 0; p < totalPages; p++) {
      if (p > 0) doc.addPage("a4", "portrait");
      const canvas = document.createElement("canvas");
      canvas.width = pageW;
      canvas.height = pageH;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, pageW, pageH);

      if (p === 0 && title) {
        ctx.fillStyle = "#4f46e5";
        ctx.font = "bold 26px Inter, Arial, sans-serif";
        ctx.fillText(title, margin, margin);
      }

      ctx.fillStyle = "#111827";
      ctx.font = "22px Inter, Arial, sans-serif";
      const startY = margin + (p === 0 && title ? 52 : 24);
      const slice = wrapped.slice(p * linesPerPage, (p + 1) * linesPerPage);
      slice.forEach((line, idx) => {
        ctx.fillText(line, margin, startY + idx * lineH);
      });

      ctx.fillStyle = "#94a3b8";
      ctx.font = "16px Inter, Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`${p + 1} / ${totalPages}`, pageW - margin, pageH - 42);
      ctx.textAlign = "left";

      doc.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
    }

    return doc.output("blob");
  }

  /* RFC-4180 aware CSV parser (handles commas/semicolons inside quotes) */
  function parseCsvLine(line, sep) {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function csvToJson(csvText) {
    const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
    if (!lines.length) return "[]";
    const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
    const headers = parseCsvLine(lines[0], sep);
    const rows = lines.slice(1).map((line) => {
      const vals = parseCsvLine(line, sep);
      const obj = {};
      headers.forEach((h, i) => {
        obj[h || `col${i + 1}`] = vals[i] ?? "";
      });
      return obj;
    });
    return JSON.stringify(rows, null, 2);
  }

  function jsonToCsv(jsonText) {
    const data = JSON.parse(jsonText);
    const arr = Array.isArray(data) ? data : [data];
    if (!arr.length) return "";
    const headers = Array.from(new Set(arr.flatMap((o) => (typeof o === "object" && o ? Object.keys(o) : ["value"]))));
    const esc = (v) => {
      const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [headers.join(","), ...arr.map((row) => headers.map((h) => esc(row?.[h])).join(","))].join("\n");
  }

  function markdownToSimpleHtml(md, title) {
    const escaped = escapeHtml(md)
      .replace(/^### (.+)$/gm, "<h3>$1</h3>")
      .replace(/^## (.+)$/gm, "<h2>$1</h2>")
      .replace(/^# (.+)$/gm, "<h1>$1</h1>")
      .replace(/^- (.+)$/gm, "<li>$1</li>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n\n+/g, "</p><p>");
    return `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title><style>body{font-family:Inter,Arial,sans-serif;max-width:780px;margin:40px auto;padding:0 20px;line-height:1.6;color:#111827}</style></head><body><p>${escaped}</p></body></html>`;
  }

  async function runDocsConversion(downloadZip) {
    if (!state.files.length) {
      showToast("Добавьте файлы в очередь для конвертации", "warning");
      return;
    }
    const target = dom.docTarget.value;
    const scale = Number(dom.pdfRenderScale.value) || 2;

    if (target === "pptx") {
      const imgItems = state.files.filter(isImageItem);
      if (!imgItems.length) {
        showToast("Для создания презентации PowerPoint (.pptx) добавьте изображения", "warning");
        return;
      }
      setBusy(true);
      try {
        setProgress(true, "Сборка презентации PowerPoint (.pptx)...", 40, 100);
        const blob = await createPptxFromImages(imgItems);
        triggerDownload(blob, "dekovert-presentation.pptx");
        imgItems.forEach((it) => {
          it.status = "done";
          it.statusText = "В PPTX";
        });
        renderQueue();
        showToast(`Презентация «dekovert-presentation.pptx» (${imgItems.length} слайдов) создана!`, "success");
      } catch (err) {
        showToast("Ошибка создания PPTX: " + err.message, "error");
      } finally {
        setTimeout(() => setProgress(false), 500);
        setBusy(false);
      }
      return;
    }

    if (target === "zip") {
      switchTab("zip");
      dom.zipPackBtn.click();
      return;
    }

    setBusy(true);
    const results = [];
    let errors = 0;
    let cancelled = false;

    for (let i = 0; i < state.files.length; i++) {
      if (state.cancelRequested) {
        cancelled = true;
        break;
      }
      const item = state.files[i];
      setProgress(true, `Обработка: ${item.name} (${i + 1}/${state.files.length})`, i, state.files.length);
      item.status = "work";
      item.statusText = "В обработке...";
      item.error = null;
      renderQueue();

      try {
        let outBlob = null;
        let outExt = target === "jpeg" ? "jpg" : target;
        const base = getBaseName(item.name);

        if (target === "pdf") {
          if (isImageItem(item)) {
            const { jsPDF } = window.jspdf;
            const img = await loadImageFromFile(item.file);
            const c = document.createElement("canvas");
            c.width = img.naturalWidth || img.width;
            c.height = img.naturalHeight || img.height;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            const orient = c.width > c.height ? "landscape" : "portrait";
            const doc = new jsPDF({ orientation: orient, unit: "mm", format: "a4" });
            const pw = doc.internal.pageSize.getWidth() - 16;
            const ph = doc.internal.pageSize.getHeight() - 16;
            const sc = Math.min(pw / c.width, ph / c.height);
            const dw = c.width * sc;
            const dh = c.height * sc;
            doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 8 + (pw - dw) / 2, 8 + (ph - dh) / 2, dw, dh);
            outBlob = doc.output("blob");
          } else if (item.ext === "docx") {
            const txt = await extractTextFromDocx(item.file);
            outBlob = await textToPdfBlob(txt, base);
          } else if (TEXT_EXTS.has(item.ext)) {
            const txt = await item.file.text();
            outBlob = await textToPdfBlob(txt, base);
          } else {
            throw new Error(`Формат .${item.ext} не поддерживается для конвертации в PDF`);
          }
        } else if (target === "docx") {
          let txt = "";
          if (item.ext === "pdf") txt = await extractTextFromPdf(item.file);
          else if (TEXT_EXTS.has(item.ext)) txt = await item.file.text();
          else throw new Error("Для .docx загрузите TXT, MD, HTML, CSV, JSON или PDF");
          outBlob = await createDocxBlob(txt, base);
        } else if (target === "png" || target === "jpeg" || target === "webp") {
          if (item.ext === "pdf") {
            const rendered = await renderPdfPagesToImages(item.file, target, scale);
            if (rendered.length === 1) {
              outBlob = rendered[0].blob;
            } else {
              const zip = new JSZip();
              rendered.forEach((p) => zip.file(`${base}-page-${p.page}.${p.ext}`, p.blob));
              outBlob = await zip.generateAsync({ type: "blob" });
              outExt = "zip";
            }
          } else if (isImageItem(item)) {
            const res = await renderImageToCanvasBlob(item.file, target, 0.9, null, "#ffffff", 0, null);
            outBlob = res.blob;
          } else {
            throw new Error("Ожидается PDF или изображение (PNG/JPG/WebP/SVG)");
          }
        } else if (target === "txt") {
          let txt = "";
          if (item.ext === "pdf") txt = await extractTextFromPdf(item.file);
          else if (item.ext === "docx") txt = await extractTextFromDocx(item.file);
          else if (item.ext === "html" || item.ext === "htm") {
            const html = await item.file.text();
            const doc = new DOMParser().parseFromString(html, "text/html");
            txt = doc.body?.innerText || doc.body?.textContent || "";
          } else if (TEXT_EXTS.has(item.ext)) {
            txt = await item.file.text();
          } else {
            throw new Error(`Невозможно извлечь текст из .${item.ext}`);
          }
          outBlob = new Blob([txt], { type: "text/plain;charset=utf-8" });
        } else if (target === "html") {
          let html = "";
          if (item.ext === "docx") html = await extractHtmlFromDocx(item.file);
          else if (TEXT_EXTS.has(item.ext)) html = markdownToSimpleHtml(await item.file.text(), base);
          else throw new Error("Для HTML загрузите DOCX, MD или TXT");
          outBlob = new Blob([html], { type: "text/html;charset=utf-8" });
        } else if (target === "md") {
          let txt = "";
          if (item.ext === "docx") txt = await extractTextFromDocx(item.file);
          else if (item.ext === "html" || item.ext === "htm") {
            const h = await item.file.text();
            txt = new DOMParser().parseFromString(h, "text/html").body?.innerText || "";
          } else if (TEXT_EXTS.has(item.ext)) txt = await item.file.text();
          else throw new Error("Для Markdown загрузите DOCX, HTML или TXT");
          outBlob = new Blob([txt], { type: "text/markdown;charset=utf-8" });
        } else if (target === "json") {
          const raw = await item.file.text();
          const jsonStr = item.ext === "csv" ? csvToJson(raw) : JSON.stringify({ filename: item.name, content: raw }, null, 2);
          outBlob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
        } else if (target === "csv") {
          const raw = await item.file.text();
          if (item.ext !== "json") throw new Error("Для конвертации в CSV нужен JSON файл");
          outBlob = new Blob([jsonToCsv(raw)], { type: "text/csv;charset=utf-8" });
        }

        item.resultBlob = outBlob;
        item.resultExt = outExt;
        item.resultName = `${base}.${outExt}`;
        item.resultSize = outBlob.size;
        item.status = "done";
        item.statusText = "Готово";
        results.push(item);
      } catch (err) {
        item.status = "error";
        item.statusText = "Ошибка";
        item.error = err.message || "Неподдерживаемое преобразование";
        errors++;
      }
      renderQueue();
    }

    setProgress(true, cancelled ? "Отменено" : "Завершено", state.files.length, state.files.length);

    if (cancelled) {
      showToast(`Обработка отменена. Успешно: ${results.length}`, "warning");
    } else if (downloadZip && results.length) {
      const zip = new JSZip();
      const used = new Set();
      results.forEach((it) => zip.file(uniqueFilename(it.resultName, used), it.resultBlob));
      const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      triggerDownload(zipBlob, `dekovert-converted-${target}.zip`);
      showToast(`Готово! Конвертировано: ${results.length}, скачан ZIP-архив`, "success");
    } else if (results.length) {
      showToast(`Обработано файлов: ${results.length}${errors ? `, ошибок: ${errors}` : ""}`, errors ? "warning" : "success");
    } else {
      showToast("Не удалось преобразовать файлы в выбранный формат", "error");
    }

    setTimeout(() => setProgress(false), 600);
    setBusy(false);
  }

  dom.docConvertOnlyBtn.addEventListener("click", () => runDocsConversion(false));
  dom.docConvertZipBtn.addEventListener("click", () => runDocsConversion(true));

  /* ====== Init ====== */
  initTheme();
  initPrefs();
  updateImageFormatUI();
  renderQueue();
})();
