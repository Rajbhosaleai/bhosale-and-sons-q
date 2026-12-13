(() => {
  'use strict';

  // Exact geometry derived from Bhosale_Quotation_Letterhead_One_Title_Fixed.pdf
  // Page dimensions in PDF points (A4: 595.2756 x 841.8898), matching 1191 x 1684 px template.png.
  const PAGE_W = 595.2756;
  const PAGE_H = 841.8898;
  const ROWS_PER_PAGE = 8;
  const DEFAULT_ROWS = 5;
  const STORAGE_KEY = 'sc_bhosale_quotation_draft_v1';
  const TEMPLATE_PNG_PATH = './template.png';

  const GEOMETRY = {
    customer: { x: 42.0, maxW: 162.0, baselineTop: 206.5, fontSize: 7.2, minFontSize: 5.8 },
    mobile:   { x: 220.0, maxW: 156.5, baselineTop: 206.5, fontSize: 7.2, minFontSize: 5.8 },
    date:     { x: 392.5, maxW: 160.0, baselineTop: 206.5, fontSize: 7.2, minFontSize: 5.8 },
    rows: [
      { top: 266.0, bottom: 307.5 },
      { top: 307.5, bottom: 348.5 },
      { top: 348.5, bottom: 389.4 },
      { top: 389.4, bottom: 429.9 },
      { top: 429.9, bottom: 471.4 },
      { top: 471.4, bottom: 512.4 },
      { top: 512.4, bottom: 553.4 },
      { top: 553.4, bottom: 593.4 }
    ],
    cols: {
      list:   { x: 49.0, w: 193.0 },
      rate:   { x: 254.0, w: 84.8, centerX: 296.4 },
      qty:    { x: 347.0, w: 90.2, centerX: 392.1 },
      amount: { x: 446.0, w: 99.5, rightX: 545.5 }
    },
    total: {
      rightX: 552.0,
      maxW: 81.5,
      baselineTop: 623.0,
      fontSize: 10.5,
      minFontSize: 7.5
    },
    inkCss: '#2f231b',
    inkRgb: [47 / 255, 35 / 255, 27 / 255]
  };

  // DOM References
  const elCustomerName = document.getElementById('customerName');
  const elMobileNumber = document.getElementById('mobileNumber');
  const elQuotationDate = document.getElementById('quotationDate');
  const elItemsBody = document.getElementById('itemsBody');
  const elFormTotalDisplay = document.getElementById('formTotalDisplay');
  const elPageHint = document.getElementById('pageHint');
  const elPreviewPageInfo = document.getElementById('previewPageInfo');
  const elPreviewPageNav = document.getElementById('previewPageNav');
  const elPageIndicator = document.getElementById('pageIndicator');
  const elLivePreviewOuter = document.getElementById('livePreviewOuter');
  const elLivePreviewSizer = document.getElementById('livePreviewSizer');
  const elLiveSheetPage = document.getElementById('liveSheetPage');
  const elPreviewModal = document.getElementById('previewModal');
  const elModalPreviewBody = document.getElementById('modalPreviewBody');
  const elModalPageCount = document.getElementById('modalPageCount');
  const elPrintContainer = document.getElementById('printContainer');
  const elToast = document.getElementById('toast');

  const btnNewQuotation = document.getElementById('btnNewQuotation');
  const btnPreview = document.getElementById('btnPreview');
  const btnDownloadPdf = document.getElementById('btnDownloadPdf');
  const btnDownloadPng = document.getElementById('btnDownloadPng');
  const btnPrint = document.getElementById('btnPrint');
  const btnClear = document.getElementById('btnClear');
  const btnAddRow = document.getElementById('btnAddRow');
  const btnPrevPage = document.getElementById('btnPrevPage');
  const btnNextPage = document.getElementById('btnNextPage');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const elModalBackdrop = document.getElementById('modalBackdrop');
  const btnModalDownloadPdf = document.getElementById('modalDownloadPdf');
  const btnModalDownloadPng = document.getElementById('modalDownloadPng');
  const btnModalPrint = document.getElementById('modalPrint');

  // Application State
  let state = createInitialState();
  let currentPreviewPage = 0;
  let toastTimer = null;
  let cachedPngBytes = null;

  function todayIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDisplayDate(iso) {
    if (!iso) return '';
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  function createEmptyRow() {
    return { list: '', rate: '', unit: '', qty: '', amount: '', manualAmount: false };
  }

  function createInitialState() {
    return {
      customerName: '',
      mobileNumber: '',
      quotationDate: todayIsoDate(),
      rows: Array.from({ length: DEFAULT_ROWS }, createEmptyRow)
    };
  }

  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length === 0) return null;
      return {
        customerName: String(parsed.customerName || ''),
        mobileNumber: String(parsed.mobileNumber || ''),
        quotationDate: String(parsed.quotationDate || todayIsoDate()),
        rows: parsed.rows.map((r) => ({
          list: String(r.list || ''),
          rate: String(r.rate || ''),
          unit: String(r.unit || ''),
          qty: String(r.qty || ''),
          amount: String(r.amount || ''),
          manualAmount: Boolean(r.manualAmount)
        }))
      };
    } catch (_) {
      return null;
    }
  }

  function showToast(message) {
    elToast.textContent = message;
    elToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2600);
  }

  function parseNumeric(val) {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  function formatNumber(num) {
    if (num === null || num === undefined || !Number.isFinite(num)) return '';
    const isInt = Math.abs(num - Math.round(num)) < 1e-9;
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: isInt ? 0 : 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  function formatRateDisplay(row) {
    const rateNum = parseNumeric(row.rate);
    if (rateNum === null) return '';
    const rateStr = formatNumber(rateNum);
    const unitStr = (row.unit || '').trim();
    return unitStr ? `${rateStr} / ${unitStr}` : rateStr;
  }

  function computeRowAmount(row) {
    const r = parseNumeric(row.rate);
    const q = parseNumeric(row.qty);
    if (r !== null && q !== null) {
      return Math.round(r * q * 100) / 100;
    }
    if (row.manualAmount) {
      return parseNumeric(row.amount);
    }
    return null;
  }

  function getActiveRows() {
    return state.rows.filter((row) => {
      const amt = computeRowAmount(row);
      return row.list.trim() !== '' || row.rate !== '' || row.qty !== '' || amt !== null;
    });
  }

  function getTotalAmount() {
    let sum = 0;
    let hasAnyAmount = false;
    for (const row of state.rows) {
      const amt = computeRowAmount(row);
      if (amt !== null) {
        sum += amt;
        hasAnyAmount = true;
      }
    }
    return { sum: Math.round(sum * 100) / 100, hasAnyAmount };
  }

  function getPaginatedPages() {
    const active = getActiveRows();
    if (active.length <= ROWS_PER_PAGE) return [active];
    const pages = [];
    for (let i = 0; i < active.length; i += ROWS_PER_PAGE) {
      pages.push(active.slice(i, i + ROWS_PER_PAGE));
    }
    return pages;
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function getTemplatePngBytes() {
    if (cachedPngBytes) return cachedPngBytes;
    const res = await fetch(TEMPLATE_PNG_PATH);
    if (!res.ok) throw new Error('Could not load template.png. Run via a local web server (http://).');
    cachedPngBytes = new Uint8Array(await res.arrayBuffer());
    return cachedPngBytes;
  }

  // Form Rendering
  function autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(36, textarea.scrollHeight)}px`;
  }

  function renderForm() {
    elCustomerName.value = state.customerName;
    elMobileNumber.value = state.mobileNumber;
    elQuotationDate.value = state.quotationDate;

    elItemsBody.innerHTML = '';
    state.rows.forEach((row, idx) => {
      const tr = document.createElement('tr');

      const tdNum = document.createElement('td');
      tdNum.className = 'col-num';
      tdNum.textContent = String(idx + 1);

      const tdList = document.createElement('td');
      tdList.className = 'col-list';
      const taList = document.createElement('textarea');
      taList.rows = 1;
      taList.placeholder = 'Work / material description';
      taList.value = row.list;
      taList.setAttribute('aria-label', `Item ${idx + 1} List`);
      taList.addEventListener('input', () => {
        row.list = taList.value;
        autoResizeTextarea(taList);
        onDataChanged(false);
      });
      tdList.appendChild(taList);

      const tdRate = document.createElement('td');
      tdRate.className = 'col-rate';
      const rateWrap = document.createElement('div');
      rateWrap.className = 'rate-cell-wrap';

      const inRate = document.createElement('input');
      inRate.type = 'number';
      inRate.min = '0';
      inRate.step = 'any';
      inRate.placeholder = '0';
      inRate.value = row.rate;
      inRate.setAttribute('aria-label', `Item ${idx + 1} Rate`);

      const inUnit = document.createElement('input');
      inUnit.type = 'text';
      inUnit.className = 'rate-unit-input';
      inUnit.setAttribute('list', 'rateUnitOptions');
      inUnit.placeholder = 'Unit';
      inUnit.value = row.unit;
      inUnit.setAttribute('aria-label', `Item ${idx + 1} Rate Unit`);

      rateWrap.append(inRate, inUnit);

      const tdQty = document.createElement('td');
      tdQty.className = 'col-qty';
      const inQty = document.createElement('input');
      inQty.type = 'number';
      inQty.min = '0';
      inQty.step = 'any';
      inQty.placeholder = '0';
      inQty.value = row.qty;
      inQty.setAttribute('aria-label', `Item ${idx + 1} Quantity`);

      const tdAmount = document.createElement('td');
      tdAmount.className = 'col-amount';
      const inAmount = document.createElement('input');
      inAmount.type = 'number';
      inAmount.min = '0';
      inAmount.step = 'any';
      inAmount.placeholder = 'Auto';
      inAmount.setAttribute('aria-label', `Item ${idx + 1} Amount`);

      const syncRowAmountInput = () => {
        const computed = computeRowAmount(row);
        inAmount.value = computed !== null ? String(computed) : '';
      };
      syncRowAmountInput();

      inRate.addEventListener('input', () => {
        row.rate = inRate.value;
        if (row.rate !== '' || row.qty !== '') row.manualAmount = false;
        syncRowAmountInput();
        onDataChanged(false);
      });

      inUnit.addEventListener('input', () => {
        row.unit = inUnit.value;
        onDataChanged(false);
      });

      inQty.addEventListener('input', () => {
        row.qty = inQty.value;
        if (row.rate !== '' || row.qty !== '') row.manualAmount = false;
        syncRowAmountInput();
        onDataChanged(false);
      });

      inAmount.addEventListener('input', () => {
        row.amount = inAmount.value;
        row.manualAmount = inAmount.value !== '';
        if (row.manualAmount && (row.rate !== '' || row.qty !== '')) {
          row.rate = '';
          row.qty = '';
          inRate.value = '';
          inQty.value = '';
        }
        onDataChanged(false);
      });

      tdRate.appendChild(rateWrap);
      tdQty.appendChild(inQty);
      tdAmount.appendChild(inAmount);

      const tdAction = document.createElement('td');
      tdAction.className = 'col-action';
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'row-remove-btn';
      btnDel.innerHTML = '&times;';
      btnDel.title = 'Remove row';
      btnDel.disabled = state.rows.length <= 1;
      btnDel.addEventListener('click', () => {
        if (state.rows.length <= 1) return;
        state.rows.splice(idx, 1);
        onDataChanged(true);
      });
      tdAction.appendChild(btnDel);

      tr.append(tdNum, tdList, tdRate, tdQty, tdAmount, tdAction);
      elItemsBody.appendChild(tr);
      requestAnimationFrame(() => autoResizeTextarea(taList));
    });

    updateTotalDisplay();
  }

  function updateTotalDisplay() {
    const { sum } = getTotalAmount();
    elFormTotalDisplay.textContent = `Rs. ${formatNumber(sum)}`;
  }

  function fitTextToWidth(text, maxW, startSize, minSize, isBold) {
    if (!text) return startSize;
    const canvas = fitTextToWidth._canvas || (fitTextToWidth._canvas = document.createElement('canvas'));
    const ctx = canvas.getContext('2d');
    let size = startSize;
    const ptToPx = 96 / 72;
    while (size > minSize) {
      ctx.font = `${isBold ? '700 ' : ''}${size * ptToPx}px Arial, Helvetica, sans-serif`;
      if (ctx.measureText(text).width <= maxW * ptToPx) break;
      size -= 0.5;
    }
    return size;
  }

  function wrapLines(text, maxW, fontSize, measureFn, maxLines = 3) {
    const rawLines = String(text || '').split(/\r?\n/);
    const lines = [];
    for (const rawLine of rawLines) {
      const words = rawLine.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (measureFn(candidate, fontSize) <= maxW) {
          current = candidate;
        } else {
          if (current) {
            lines.push(current);
            current = word;
          } else {
            let chunk = '';
            for (const ch of word) {
              if (measureFn(chunk + ch, fontSize) <= maxW) {
                chunk += ch;
              } else {
                if (chunk) lines.push(chunk);
                chunk = ch;
              }
            }
            current = chunk;
          }
        }
        if (lines.length >= maxLines) break;
      }
      if (current && lines.length < maxLines) lines.push(current);
      if (lines.length >= maxLines) break;
    }
    return lines.slice(0, maxLines);
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildSheetElement(pageRows, isLastPage) {
    const page = document.createElement('div');
    page.className = 'sheet-page';

    const bg = document.createElement('img');
    bg.className = 'sheet-bg';
    bg.alt = 'S.C. Bhosale Quotation Letterhead';
    bg.src = TEMPLATE_PNG_PATH;
    page.appendChild(bg);

    const overlay = document.createElement('div');
    overlay.className = 'sheet-overlay';

    const addHeaderField = (text, spec) => {
      if (!text) return;
      const div = document.createElement('div');
      div.className = 'ov-field';
      const fittedSize = fitTextToWidth(text, spec.maxW, spec.fontSize, spec.minFontSize, false);
      div.style.left = `${spec.x}pt`;
      div.style.width = `${spec.maxW}pt`;
      div.style.top = `${spec.baselineTop - fittedSize * 0.82}pt`;
      div.style.fontSize = `${fittedSize}pt`;
      div.textContent = text;
      overlay.appendChild(div);
    };

    addHeaderField(state.customerName.trim(), GEOMETRY.customer);
    addHeaderField(state.mobileNumber.trim(), GEOMETRY.mobile);
    addHeaderField(formatDisplayDate(state.quotationDate), GEOMETRY.date);

    const ptToPx = 96 / 72;
    const measureDom = (txt, sz) => {
      const c = fitTextToWidth._canvas || (fitTextToWidth._canvas = document.createElement('canvas'));
      const ctx = c.getContext('2d');
      ctx.font = `${sz * ptToPx}px Arial, Helvetica, sans-serif`;
      return ctx.measureText(txt).width / ptToPx;
    };

    pageRows.forEach((row, idx) => {
      const rowGeo = GEOMETRY.rows[idx];
      if (!rowGeo) return;
      const rowH = rowGeo.bottom - rowGeo.top;

      const listText = row.list.trim();
      if (listText) {
        let listFont = 9.5;
        let lines = wrapLines(listText, GEOMETRY.cols.list.w, listFont, measureDom, 3);
        if (lines.length >= 3) {
          listFont = 8.5;
          lines = wrapLines(listText, GEOMETRY.cols.list.w, listFont, measureDom, 3);
        }
        const divList = document.createElement('div');
        divList.className = 'ov-cell ov-cell-list';
        divList.style.left = `${GEOMETRY.cols.list.x}pt`;
        divList.style.top = `${rowGeo.top}pt`;
        divList.style.width = `${GEOMETRY.cols.list.w}pt`;
        divList.style.height = `${rowH}pt`;
        divList.style.fontSize = `${listFont}pt`;
        divList.innerHTML = lines.map((l) => escapeHtml(l)).join('<br>');
        overlay.appendChild(divList);
      }

      const rateStr = formatRateDisplay(row);
      if (rateStr) {
        const rateSize = fitTextToWidth(rateStr, GEOMETRY.cols.rate.w, 10.0, 6.8, false);
        const divRate = document.createElement('div');
        divRate.className = 'ov-cell ov-cell-center';
        divRate.style.left = `${GEOMETRY.cols.rate.x}pt`;
        divRate.style.top = `${rowGeo.top}pt`;
        divRate.style.width = `${GEOMETRY.cols.rate.w}pt`;
        divRate.style.height = `${rowH}pt`;
        divRate.style.fontSize = `${rateSize}pt`;
        divRate.textContent = rateStr;
        overlay.appendChild(divRate);
      }

      const qtyNum = parseNumeric(row.qty);
      if (qtyNum !== null) {
        const qtyStr = formatNumber(qtyNum);
        const qtySize = fitTextToWidth(qtyStr, GEOMETRY.cols.qty.w, 10.0, 7.5, false);
        const divQty = document.createElement('div');
        divQty.className = 'ov-cell ov-cell-center';
        divQty.style.left = `${GEOMETRY.cols.qty.x}pt`;
        divQty.style.top = `${rowGeo.top}pt`;
        divQty.style.width = `${GEOMETRY.cols.qty.w}pt`;
        divQty.style.height = `${rowH}pt`;
        divQty.style.fontSize = `${qtySize}pt`;
        divQty.textContent = qtyStr;
        overlay.appendChild(divQty);
      }

      const amtNum = computeRowAmount(row);
      if (amtNum !== null) {
        const amtStr = formatNumber(amtNum);
        const amtSize = fitTextToWidth(amtStr, GEOMETRY.cols.amount.w, 10.0, 7.5, false);
        const divAmt = document.createElement('div');
        divAmt.className = 'ov-cell ov-cell-right';
        divAmt.style.left = `${GEOMETRY.cols.amount.x}pt`;
        divAmt.style.top = `${rowGeo.top}pt`;
        divAmt.style.width = `${GEOMETRY.cols.amount.w}pt`;
        divAmt.style.height = `${rowH}pt`;
        divAmt.style.fontSize = `${amtSize}pt`;
        divAmt.textContent = amtStr;
        overlay.appendChild(divAmt);
      }
    });

    const { sum, hasAnyAmount } = getTotalAmount();
    if (isLastPage && hasAnyAmount) {
      const totalStr = `Rs. ${formatNumber(sum)}`;
      const totalSize = fitTextToWidth(totalStr, GEOMETRY.total.maxW, GEOMETRY.total.fontSize, GEOMETRY.total.minFontSize, true);
      const divTotal = document.createElement('div');
      divTotal.className = 'ov-total';
      divTotal.style.left = `${GEOMETRY.total.rightX - GEOMETRY.total.maxW}pt`;
      divTotal.style.width = `${GEOMETRY.total.maxW}pt`;
      divTotal.style.top = `${GEOMETRY.total.baselineTop - totalSize * 0.84}pt`;
      divTotal.style.fontSize = `${totalSize}pt`;
      divTotal.textContent = totalStr;
      overlay.appendChild(divTotal);
    }

    page.appendChild(overlay);
    return page;
  }

  function scaleSheetToFit(sizerEl, pageEl, availableWidthPx) {
    const baseWidthPx = PAGE_W * (96 / 72);
    const baseHeightPx = PAGE_H * (96 / 72);
    const scale = Math.min(1, Math.max(0.25, availableWidthPx / baseWidthPx));
    pageEl.style.transform = `scale(${scale})`;
    sizerEl.style.width = `${baseWidthPx * scale}px`;
    sizerEl.style.height = `${baseHeightPx * scale}px`;
  }

  function renderLivePreview() {
    const pages = getPaginatedPages();
    if (currentPreviewPage >= pages.length) currentPreviewPage = pages.length - 1;
    const isLastPage = currentPreviewPage === pages.length - 1;
    const sheet = buildSheetElement(pages[currentPreviewPage], isLastPage);

    elLiveSheetPage.innerHTML = sheet.innerHTML;

    const activeCount = getActiveRows().length;
    elPageHint.textContent =
      activeCount > ROWS_PER_PAGE
        ? `${activeCount} items (${pages.length} pages using the exact letterhead).`
        : 'Template fits 8 rows per page. Amount calculates automatically.';

    elPreviewPageInfo.textContent = `Page ${currentPreviewPage + 1} of ${pages.length} • Exact Locked Letterhead`;
    if (pages.length > 1) {
      elPreviewPageNav.hidden = false;
      elPageIndicator.textContent = `${currentPreviewPage + 1} / ${pages.length}`;
      btnPrevPage.disabled = currentPreviewPage === 0;
      btnNextPage.disabled = currentPreviewPage === pages.length - 1;
    } else {
      elPreviewPageNav.hidden = true;
    }

    syncLivePreviewScale();
  }

  function syncLivePreviewScale() {
    const outerStyle = getComputedStyle(elLivePreviewOuter);
    const padX = parseFloat(outerStyle.paddingLeft) + parseFloat(outerStyle.paddingRight);
    const avail = Math.max(240, elLivePreviewOuter.clientWidth - padX - 4);
    scaleSheetToFit(elLivePreviewSizer, elLiveSheetPage, avail);
  }

  function renderModalPreview() {
    const pages = getPaginatedPages();
    elModalPreviewBody.innerHTML = '';
    elModalPageCount.textContent = `${pages.length} ${pages.length === 1 ? 'Page' : 'Pages'} • A4`;

    const avail = Math.max(260, elModalPreviewBody.clientWidth - 48);
    pages.forEach((pageRows, idx) => {
      const sizer = document.createElement('div');
      sizer.className = 'preview-stage-sizer';
      const sheet = buildSheetElement(pageRows, idx === pages.length - 1);
      sizer.appendChild(sheet);
      elModalPreviewBody.appendChild(sizer);
      scaleSheetToFit(sizer, sheet, Math.min(avail, 794));
    });
  }

  function renderPrintSheets() {
    const pages = getPaginatedPages();
    elPrintContainer.innerHTML = '';
    pages.forEach((pageRows, idx) => {
      const sheet = buildSheetElement(pageRows, idx === pages.length - 1);
      elPrintContainer.appendChild(sheet);
    });
  }

  function onDataChanged(reRenderRows) {
    saveDraft();
    if (reRenderRows) renderForm();
    else updateTotalDisplay();
    renderLivePreview();
    if (!elPreviewModal.hidden) renderModalPreview();
  }

  function getExportBaseName() {
    const rawName = state.customerName.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
    const dateStr = formatDisplayDate(state.quotationDate) || todayIsoDate();
    return rawName ? `Quotation_${rawName}_${dateStr}` : `Quotation_SC_Bhosale_${dateStr}`;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // High-DPI Canvas PNG Generator (2382 x 3368)
  async function generatePngBlobs() {
    const img = await loadImageElement(TEMPLATE_PNG_PATH);
    const W = 2382;
    const H = 3368;
    const ptToCanvasX = W / PAGE_W;
    const ptToCanvasY = H / PAGE_H;
    const pages = getPaginatedPages();
    const { sum, hasAnyAmount } = getTotalAmount();

    const blobs = [];
    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.drawImage(img, 0, 0, W, H);
      ctx.fillStyle = GEOMETRY.inkCss;
      ctx.textBaseline = 'alphabetic';

      const measurePt = (txt, szPt, bold) => {
        ctx.font = `${bold ? 'bold ' : ''}${szPt * ptToCanvasY}px Arial, Helvetica, sans-serif`;
        return ctx.measureText(txt).width / ptToCanvasX;
      };

      const fitSizePt = (txt, maxWPt, startPt, minPt, bold) => {
        let s = startPt;
        while (s > minPt && measurePt(txt, s, bold) > maxWPt) s -= 0.5;
        return s;
      };

      const drawHeaderText = (txt, spec) => {
        if (!txt) return;
        const sz = fitSizePt(txt, spec.maxW, spec.fontSize, spec.minFontSize, false);
        ctx.font = `${sz * ptToCanvasY}px Arial, Helvetica, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(txt, spec.x * ptToCanvasX, spec.baselineTop * ptToCanvasY);
      };

      drawHeaderText(state.customerName.trim(), GEOMETRY.customer);
      drawHeaderText(state.mobileNumber.trim(), GEOMETRY.mobile);
      drawHeaderText(formatDisplayDate(state.quotationDate), GEOMETRY.date);

      pages[pIdx].forEach((row, idx) => {
        const rowGeo = GEOMETRY.rows[idx];
        if (!rowGeo) return;
        const midY = (rowGeo.top + rowGeo.bottom) / 2;

        const listText = row.list.trim();
        if (listText) {
          let listFont = 9.5;
          let lines = wrapLines(listText, GEOMETRY.cols.list.w, listFont, (t, s) => measurePt(t, s, false), 3);
          if (lines.length >= 3) {
            listFont = 8.5;
            lines = wrapLines(listText, GEOMETRY.cols.list.w, listFont, (t, s) => measurePt(t, s, false), 3);
          }
          const lineH = listFont * 1.28;
          const totalBlockH = lines.length * lineH;
          const firstBaseline = midY - totalBlockH / 2 + listFont * 0.9;
          ctx.font = `${listFont * ptToCanvasY}px Arial, Helvetica, sans-serif`;
          ctx.textAlign = 'left';
          lines.forEach((line, lIdx) => {
            ctx.fillText(line, GEOMETRY.cols.list.x * ptToCanvasX, (firstBaseline + lIdx * lineH) * ptToCanvasY);
          });
        }

        const rateStr = formatRateDisplay(row);
        if (rateStr) {
          const sz = fitSizePt(rateStr, GEOMETRY.cols.rate.w, 10.0, 6.8, false);
          ctx.font = `${sz * ptToCanvasY}px Arial, Helvetica, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(rateStr, GEOMETRY.cols.rate.centerX * ptToCanvasX, (midY + sz * 0.35) * ptToCanvasY);
        }

        const qtyNum = parseNumeric(row.qty);
        if (qtyNum !== null) {
          const qtyStr = formatNumber(qtyNum);
          const sz = fitSizePt(qtyStr, GEOMETRY.cols.qty.w, 10.0, 7.5, false);
          ctx.font = `${sz * ptToCanvasY}px Arial, Helvetica, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(qtyStr, GEOMETRY.cols.qty.centerX * ptToCanvasX, (midY + sz * 0.35) * ptToCanvasY);
        }

        const amtNum = computeRowAmount(row);
        if (amtNum !== null) {
          const amtStr = formatNumber(amtNum);
          const sz = fitSizePt(amtStr, GEOMETRY.cols.amount.w, 10.0, 7.5, false);
          ctx.font = `${sz * ptToCanvasY}px Arial, Helvetica, sans-serif`;
          ctx.textAlign = 'right';
          ctx.fillText(amtStr, GEOMETRY.cols.amount.rightX * ptToCanvasX, (midY + sz * 0.35) * ptToCanvasY);
        }
      });

      if (pIdx === pages.length - 1 && hasAnyAmount) {
        const totalStr = `Rs. ${formatNumber(sum)}`;
        const sz = fitSizePt(totalStr, GEOMETRY.total.maxW, GEOMETRY.total.fontSize, GEOMETRY.total.minFontSize, true);
        ctx.font = `bold ${sz * ptToCanvasY}px Arial, Helvetica, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(totalStr, GEOMETRY.total.rightX * ptToCanvasX, GEOMETRY.total.baselineTop * ptToCanvasY);
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      blobs.push(blob);
    }
    return blobs;
  }

  // Exact A4 PDF Generator using pdf-lib + locked template.png
  async function generatePdfBlob() {
    if (!window.PDFLib) {
      throw new Error('PDF library could not be loaded. Please check your internet connection.');
    }
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const pngBytes = await getTemplatePngBytes();
    const pagesData = getPaginatedPages();
    const { sum, hasAnyAmount } = getTotalAmount();

    const outDoc = await PDFDocument.create();
    const bgImage = await outDoc.embedPng(pngBytes);
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
    const inkColor = rgb(GEOMETRY.inkRgb[0], GEOMETRY.inkRgb[1], GEOMETRY.inkRgb[2]);

    const sanitizePdfText = (s) =>
      String(s || '')
        .replace(/₹/g, 'Rs.')
        .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');

    const fitPdfSize = (text, maxW, startSize, minSize, font) => {
      let s = startSize;
      while (s > minSize && font.widthOfTextAtSize(text, s) > maxW) s -= 0.5;
      return s;
    };

    for (let pIdx = 0; pIdx < pagesData.length; pIdx++) {
      const page = outDoc.addPage([PAGE_W, PAGE_H]);
      page.drawImage(bgImage, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });

      const toPdfY = (topPt) => PAGE_H - topPt;

      const drawHeaderField = (rawText, spec) => {
        const text = sanitizePdfText(rawText.trim());
        if (!text) return;
        const sz = fitPdfSize(text, spec.maxW, spec.fontSize, spec.minFontSize, fontRegular);
        page.drawText(text, {
          x: spec.x,
          y: toPdfY(spec.baselineTop),
          size: sz,
          font: fontRegular,
          color: inkColor
        });
      };

      drawHeaderField(state.customerName, GEOMETRY.customer);
      drawHeaderField(state.mobileNumber, GEOMETRY.mobile);
      drawHeaderField(formatDisplayDate(state.quotationDate), GEOMETRY.date);

      pagesData[pIdx].forEach((row, idx) => {
        const rowGeo = GEOMETRY.rows[idx];
        if (!rowGeo) return;
        const midY = (rowGeo.top + rowGeo.bottom) / 2;

        const cleanList = sanitizePdfText(row.list.trim());
        if (cleanList) {
          let listFont = 9.5;
          let lines = wrapLines(cleanList, GEOMETRY.cols.list.w, listFont, (t, s) => fontRegular.widthOfTextAtSize(t, s), 3);
          if (lines.length >= 3) {
            listFont = 8.5;
            lines = wrapLines(cleanList, GEOMETRY.cols.list.w, listFont, (t, s) => fontRegular.widthOfTextAtSize(t, s), 3);
          }
          const lineH = listFont * 1.28;
          const totalBlockH = lines.length * lineH;
          const firstBaselineTop = midY - totalBlockH / 2 + listFont * 0.9;

          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: GEOMETRY.cols.list.x,
              y: toPdfY(firstBaselineTop + lIdx * lineH),
              size: listFont,
              font: fontRegular,
              color: inkColor
            });
          });
        }

        const rateStr = sanitizePdfText(formatRateDisplay(row));
        if (rateStr) {
          const sz = fitPdfSize(rateStr, GEOMETRY.cols.rate.w, 10.0, 6.8, fontRegular);
          const w = fontRegular.widthOfTextAtSize(rateStr, sz);
          page.drawText(rateStr, {
            x: GEOMETRY.cols.rate.centerX - w / 2,
            y: toPdfY(midY + sz * 0.35),
            size: sz,
            font: fontRegular,
            color: inkColor
          });
        }

        const qtyNum = parseNumeric(row.qty);
        if (qtyNum !== null) {
          const qtyStr = formatNumber(qtyNum);
          const sz = fitPdfSize(qtyStr, GEOMETRY.cols.qty.w, 10.0, 7.5, fontRegular);
          const w = fontRegular.widthOfTextAtSize(qtyStr, sz);
          page.drawText(qtyStr, {
            x: GEOMETRY.cols.qty.centerX - w / 2,
            y: toPdfY(midY + sz * 0.35),
            size: sz,
            font: fontRegular,
            color: inkColor
          });
        }

        const amtNum = computeRowAmount(row);
        if (amtNum !== null) {
          const amtStr = formatNumber(amtNum);
          const sz = fitPdfSize(amtStr, GEOMETRY.cols.amount.w, 10.0, 7.5, fontRegular);
          const w = fontRegular.widthOfTextAtSize(amtStr, sz);
          page.drawText(amtStr, {
            x: GEOMETRY.cols.amount.rightX - w,
            y: toPdfY(midY + sz * 0.35),
            size: sz,
            font: fontRegular,
            color: inkColor
          });
        }
      });

      if (pIdx === pagesData.length - 1 && hasAnyAmount) {
        const totalStr = `Rs. ${formatNumber(sum)}`;
        const sz = fitPdfSize(totalStr, GEOMETRY.total.maxW, GEOMETRY.total.fontSize, GEOMETRY.total.minFontSize, fontBold);
        const w = fontBold.widthOfTextAtSize(totalStr, sz);
        page.drawText(totalStr, {
          x: GEOMETRY.total.rightX - w,
          y: toPdfY(GEOMETRY.total.baselineTop),
          size: sz,
          font: fontBold,
          color: inkColor
        });
      }
    }

    const pdfBytes = await outDoc.save();
    return new Blob([pdfBytes], { type: 'application/pdf' });
  }

  // Action Handlers
  function resetForm(message) {
    state = createInitialState();
    currentPreviewPage = 0;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    renderForm();
    renderLivePreview();
    if (!elPreviewModal.hidden) closeModal();
    elCustomerName.focus();
    if (message) showToast(message);
  }

  function openModal() {
    elPreviewModal.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => renderModalPreview());
  }

  function closeModal() {
    elPreviewModal.hidden = true;
    document.body.style.overflow = '';
  }

  async function handleDownloadPdf() {
    try {
      btnDownloadPdf.disabled = true;
      btnModalDownloadPdf.disabled = true;
      const blob = await generatePdfBlob();
      triggerDownload(blob, `${getExportBaseName()}.pdf`);
      showToast('PDF quotation downloaded.');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate PDF: ' + (err.message || 'Unknown error'));
    } finally {
      btnDownloadPdf.disabled = false;
      btnModalDownloadPdf.disabled = false;
    }
  }

  async function handleDownloadPng() {
    try {
      btnDownloadPng.disabled = true;
      btnModalDownloadPng.disabled = true;
      const blobs = await generatePngBlobs();
      const base = getExportBaseName();
      blobs.forEach((blob, idx) => {
        const suffix = blobs.length > 1 ? `_Page_${idx + 1}` : '';
        triggerDownload(blob, `${base}${suffix}.png`);
      });
      showToast(blobs.length > 1 ? `Downloaded ${blobs.length} PNG pages.` : 'PNG quotation downloaded.');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate PNG: ' + (err.message || 'Unknown error'));
    } finally {
      btnDownloadPng.disabled = false;
      btnModalDownloadPng.disabled = false;
    }
  }

  function handlePrint() {
    renderPrintSheets();
    setTimeout(() => window.print(), 80);
  }

  // Event Listeners
  elCustomerName.addEventListener('input', () => {
    state.customerName = elCustomerName.value;
    onDataChanged(false);
  });

  elMobileNumber.addEventListener('input', () => {
    state.mobileNumber = elMobileNumber.value;
    onDataChanged(false);
  });

  elQuotationDate.addEventListener('input', () => {
    state.quotationDate = elQuotationDate.value;
    onDataChanged(false);
  });

  btnAddRow.addEventListener('click', () => {
    state.rows.push(createEmptyRow());
    onDataChanged(true);
    const inputs = elItemsBody.querySelectorAll('textarea');
    if (inputs.length > 0) inputs[inputs.length - 1].focus();
  });

  btnNewQuotation.addEventListener('click', () => resetForm('Ready for a new quotation.'));
  btnClear.addEventListener('click', () => resetForm('Form cleared.'));
  btnPreview.addEventListener('click', openModal);
  btnCloseModal.addEventListener('click', closeModal);
  elModalBackdrop.addEventListener('click', closeModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !elPreviewModal.hidden) closeModal();
  });

  btnPrevPage.addEventListener('click', () => {
    if (currentPreviewPage > 0) {
      currentPreviewPage--;
      renderLivePreview();
    }
  });

  btnNextPage.addEventListener('click', () => {
    const pages = getPaginatedPages();
    if (currentPreviewPage < pages.length - 1) {
      currentPreviewPage++;
      renderLivePreview();
    }
  });

  btnDownloadPdf.addEventListener('click', handleDownloadPdf);
  btnModalDownloadPdf.addEventListener('click', handleDownloadPdf);
  btnDownloadPng.addEventListener('click', handleDownloadPng);
  btnModalDownloadPng.addEventListener('click', handleDownloadPng);
  btnPrint.addEventListener('click', handlePrint);
  btnModalPrint.addEventListener('click', handlePrint);
  window.addEventListener('beforeprint', renderPrintSheets);

  let resizeRafId = null;
  const ro = new ResizeObserver(() => {
    if (resizeRafId) cancelAnimationFrame(resizeRafId);
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      syncLivePreviewScale();
      if (!elPreviewModal.hidden) renderModalPreview();
    });
  });
  ro.observe(elLivePreviewOuter);

  const saved = loadDraft();
  if (saved) state = saved;
  renderForm();
  renderLivePreview();
})();
