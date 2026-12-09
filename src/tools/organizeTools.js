// Organize & Edit PDF Tools: Merge, Split, Compress, Rotate, Delete Pages, Crop

import {
  createDemoPdfBytes,
  downloadBytes,
  formatBytes,
  getPDFLib,
  loadPdfJsDoc,
  parsePageRanges,
  readFileBytes,
  renderPageToCanvas,
} from '../utils/pdfCore.js';

export function renderOrganizeTool(toolId, container) {
  switch (toolId) {
    case 'merge-pdf':
      return renderMergeTool(container);
    case 'split-pdf':
      return renderSplitTool(container);
    case 'compress-pdf':
      return renderCompressTool(container);
    case 'rotate-pdf':
      return renderRotateTool(container);
    case 'delete-pages':
      return renderDeleteTool(container);
    case 'crop-pdf':
      return renderCropTool(container);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 1. GHÉP PDF (MERGE)
// ---------------------------------------------------------------------------
function renderMergeTool(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Ghép nhiều file PDF thành 1 file</h3>
      <div class="toolbar-row">
        <input type="file" id="mg-files" accept="application/pdf" multiple class="input-file" />
        <button id="mg-demo" class="btn btn-soft">Thêm 2 file mẫu</button>
        <button id="mg-run" class="btn btn-primary" disabled>Ghép & Tải PDF</button>
      </div>
      <div id="mg-list" class="file-list"></div>
      <p id="mg-status" class="status-text">Chọn từ 2 file PDF trở lên để ghép.</p>
    </div>
  `;
  const files = []; // { name, bytes, pages }
  const inp = container.querySelector('#mg-files');
  const listEl = container.querySelector('#mg-list');
  const runBtn = container.querySelector('#mg-run');
  const statusEl = container.querySelector('#mg-status');

  async function addBytes(name, bytes) {
    const { PDFDocument } = getPDFLib();
    const doc = await PDFDocument.load(bytes);
    files.push({ name, bytes, pages: doc.getPageCount() });
  }

  function redraw() {
    listEl.innerHTML = '';
    files.forEach((f, idx) => {
      const row = document.createElement('div');
      row.className = 'file-row';
      row.innerHTML = `
        <span><strong>${idx + 1}.</strong> ${f.name} <em class="muted">(${f.pages} trang • ${formatBytes(f.bytes.length)})</em></span>
        <span class="row-actions">
          <button class="btn btn-soft btn-xs" data-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn btn-soft btn-xs" data-act="dn" ${idx === files.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn btn-danger btn-xs" data-act="del">Xóa</button>
        </span>
      `;
      row.querySelector('[data-act="up"]').onclick = () => {
        [files[idx - 1], files[idx]] = [files[idx], files[idx - 1]];
        redraw();
      };
      row.querySelector('[data-act="dn"]').onclick = () => {
        [files[idx + 1], files[idx]] = [files[idx], files[idx + 1]];
        redraw();
      };
      row.querySelector('[data-act="del"]').onclick = () => {
        files.splice(idx, 1);
        redraw();
      };
      listEl.appendChild(row);
    });
    runBtn.disabled = files.length < 2;
    const totalP = files.reduce((s, x) => s + x.pages, 0);
    statusEl.textContent = files.length ? `Đã chọn ${files.length} file (${totalP} trang).` : 'Chọn từ 2 file PDF trở lên để ghép.';
  }

  inp.addEventListener('change', async (e) => {
    for (const f of e.target.files || []) {
      await addBytes(f.name, await readFileBytes(f));
    }
    redraw();
  });

  container.querySelector('#mg-demo').addEventListener('click', async () => {
    await addBytes('Tai_lieu_1.pdf', await createDemoPdfBytes('Tài liệu phần 1'));
    await addBytes('Tai_lieu_2.pdf', await createDemoPdfBytes('Tài liệu phần 2'));
    redraw();
  });

  runBtn.addEventListener('click', async () => {
    try {
      statusEl.textContent = 'Đang ghép PDF...';
      const { PDFDocument } = getPDFLib();
      const merged = await PDFDocument.create();
      for (const f of files) {
        const src = await PDFDocument.load(f.bytes);
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const out = await merged.save();
      downloadBytes(out, 'Merged_SmartPDF.pdf');
      statusEl.textContent = `Đã ghép xong ${merged.getPageCount()} trang (${formatBytes(out.length)}).`;
    } catch (err) {
      statusEl.textContent = `Lỗi: ${err.message}`;
    }
  });
}

// ---------------------------------------------------------------------------
// 2. TÁCH PDF (SPLIT)
// ---------------------------------------------------------------------------
function renderSplitTool(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Tách trang PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="sp-file" accept="application/pdf" class="input-file" />
        <button id="sp-demo" class="btn btn-soft">Dùng PDF mẫu</button>
      </div>
      <div class="row-2" style="margin-top:10px">
        <div class="field">
          <label>Chế độ tách</label>
          <select id="sp-mode" class="input">
            <option value="range">Trích xuất theo khoảng trang (VD: 1-2, 4)</option>
            <option value="every">Chia mỗi N trang thành 1 file (tải ZIP)</option>
            <option value="single">Tách từng trang thành từng file riêng (tải ZIP)</option>
          </select>
        </div>
        <div class="field">
          <label id="sp-param-lbl">Khoảng trang cần trích xuất</label>
          <input type="text" id="sp-param" class="input" value="1-2" placeholder="VD: 1-2, 3" />
        </div>
      </div>
      <div class="toolbar-row" style="margin-top:8px">
        <button id="sp-run" class="btn btn-primary" disabled>Tách & Tải xuống</button>
        <span id="sp-status" class="status-text">Chưa nạp PDF.</span>
      </div>
      <div id="sp-thumbs" class="thumb-grid"></div>
    </div>
  `;
  let pdfBytes = null;
  let numPages = 0;
  const modeEl = container.querySelector('#sp-mode');
  const paramEl = container.querySelector('#sp-param');
  const paramLbl = container.querySelector('#sp-param-lbl');
  const runBtn = container.querySelector('#sp-run');
  const statusEl = container.querySelector('#sp-status');
  const thumbsEl = container.querySelector('#sp-thumbs');

  modeEl.addEventListener('change', () => {
    if (modeEl.value === 'range') {
      paramLbl.textContent = 'Khoảng trang cần trích xuất';
      paramEl.value = '1-2';
      paramEl.disabled = false;
    } else if (modeEl.value === 'every') {
      paramLbl.textContent = 'Số trang mỗi file (N)';
      paramEl.value = '1';
      paramEl.disabled = false;
    } else {
      paramLbl.textContent = 'Tách mỗi trang thành 1 file PDF riêng';
      paramEl.disabled = true;
    }
  });

  async function load(bytes, name) {
    pdfBytes = bytes;
    const jsDoc = await loadPdfJsDoc(bytes);
    numPages = jsDoc.numPages;
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}" (${numPages} trang).`;
    thumbsEl.innerHTML = '';
    for (let p = 1; p <= numPages; p++) {
      const { canvas } = await renderPageToCanvas(jsDoc, p, 0.35);
      const card = document.createElement('div');
      card.className = 'thumb-card';
      card.appendChild(canvas);
      card.insertAdjacentHTML('beforeend', `<span>Trang ${p}</span>`);
      thumbsEl.appendChild(card);
    }
  }

  container.querySelector('#sp-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#sp-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu tách trang'), 'Mau_tach_trang.pdf');
  });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes) return;
    try {
      const { PDFDocument } = getPDFLib();
      const src = await PDFDocument.load(pdfBytes);
      if (modeEl.value === 'range') {
        const pages = parsePageRanges(paramEl.value, numPages);
        if (!pages.length) throw new Error('Khoảng trang không hợp lệ.');
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, pages.map((p) => p - 1));
        copied.forEach((p) => outDoc.addPage(p));
        const out = await outDoc.save();
        downloadBytes(out, 'Split_Extract.pdf');
        statusEl.textContent = `Đã trích xuất ${pages.length} trang (${pages.join(', ')}).`;
      } else {
        const chunk = modeEl.value === 'single' ? 1 : Math.max(1, parseInt(paramEl.value || '1', 10));
        const zip = new window.JSZip();
        let part = 1;
        for (let i = 0; i < numPages; i += chunk) {
          const outDoc = await PDFDocument.create();
          const idxs = [];
          for (let j = i; j < Math.min(numPages, i + chunk); j++) idxs.push(j);
          const copied = await outDoc.copyPages(src, idxs);
          copied.forEach((p) => outDoc.addPage(p));
          zip.file(`Phan_${part}_trang_${idxs[0] + 1}-${idxs[idxs.length - 1] + 1}.pdf`, await outDoc.save());
          part++;
        }
        const blob = await zip.generateAsync({ type: 'blob' });
        downloadBytes(blob, 'Split_PDFs.zip', 'application/zip');
        statusEl.textContent = `Đã tách thành ${part - 1} file PDF trong gói ZIP.`;
      }
    } catch (err) {
      statusEl.textContent = `Lỗi: ${err.message}`;
    }
  });
}

// ---------------------------------------------------------------------------
// 3. NÉN PDF (COMPRESS)
// ---------------------------------------------------------------------------
function renderCompressTool(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Nén giảm dung lượng PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="cp-file" accept="application/pdf" class="input-file" />
        <button id="cp-demo" class="btn btn-soft">Dùng PDF mẫu</button>
      </div>
      <div class="row-2" style="margin-top:10px">
        <div class="field">
          <label>Mức độ nén</label>
          <select id="cp-level" class="input">
            <option value="lossless">Nhẹ — Tối ưu cấu trúc (Giữ 100% chữ vector)</option>
            <option value="medium" selected>Trung bình — Cân bằng dung lượng & độ nét (110 DPI)</option>
            <option value="strong">Mạnh — Dung lượng nhỏ nhất (75 DPI)</option>
          </select>
        </div>
        <div class="field">
          <label>Chất lượng ảnh JPEG: <span id="cp-q-val">72%</span></label>
          <input type="range" id="cp-q" min="35" max="95" value="72" />
        </div>
      </div>
      <div class="toolbar-row" style="margin-top:8px">
        <button id="cp-run" class="btn btn-primary" disabled>Nén & Tải PDF</button>
        <span id="cp-status" class="status-text">Chưa nạp PDF.</span>
      </div>
    </div>
  `;
  let pdfBytes = null;
  let origName = 'document.pdf';
  const qEl = container.querySelector('#cp-q');
  const qVal = container.querySelector('#cp-q-val');
  const levelEl = container.querySelector('#cp-level');
  const runBtn = container.querySelector('#cp-run');
  const statusEl = container.querySelector('#cp-status');

  qEl.addEventListener('input', () => (qVal.textContent = `${qEl.value}%`));

  function setFile(bytes, name) {
    pdfBytes = bytes;
    origName = name;
    runBtn.disabled = false;
    statusEl.textContent = `File gốc: "${name}" — Dung lượng: ${formatBytes(bytes.length)}`;
  }

  container.querySelector('#cp-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) setFile(await readFileBytes(f), f.name);
  });
  container.querySelector('#cp-demo').addEventListener('click', async () => {
    setFile(await createDemoPdfBytes('Tài liệu mẫu nén PDF'), 'Tai_lieu_mau.pdf');
  });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes) return;
    try {
      const { PDFDocument } = getPDFLib();
      let out;
      if (levelEl.value === 'lossless') {
        statusEl.textContent = 'Đang tối ưu cấu trúc PDF...';
        const src = await PDFDocument.load(pdfBytes);
        const clean = await PDFDocument.create();
        const copied = await clean.copyPages(src, src.getPageIndices());
        copied.forEach((p) => clean.addPage(p));
        out = await clean.save({ useObjectStreams: true, addDefaultPage: false });
      } else {
        const scale = levelEl.value === 'medium' ? 1.5 : 1.04;
        const qual = Number(qEl.value) / 100;
        const jsDoc = await loadPdfJsDoc(pdfBytes);
        const outDoc = await PDFDocument.create();
        for (let p = 1; p <= jsDoc.numPages; p++) {
          statusEl.textContent = `Đang nén trang ${p}/${jsDoc.numPages}...`;
          const page = await jsDoc.getPage(p);
          const origVp = page.getViewport({ scale: 1 });
          const { canvas } = await renderPageToCanvas(jsDoc, p, scale);
          const jpgUrl = canvas.toDataURL('image/jpeg', qual);
          const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (c) => c.charCodeAt(0));
          const img = await outDoc.embedJpg(jpgBytes);
          const pdfPage = outDoc.addPage([origVp.width, origVp.height]);
          pdfPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
        }
        out = await outDoc.save({ useObjectStreams: true });
      }
      const ratio = ((1 - out.length / pdfBytes.length) * 100).toFixed(1);
      downloadBytes(out, `Compressed_${origName}`);
      statusEl.textContent = `Hoàn tất! Gốc: ${formatBytes(pdfBytes.length)} → Sau nén: ${formatBytes(out.length)} (Giảm ${ratio}%)`;
    } catch (err) {
      statusEl.textContent = `Lỗi: ${err.message}`;
    }
  });
}

// ---------------------------------------------------------------------------
// 4. XOAY PDF (ROTATE)
// ---------------------------------------------------------------------------
function renderRotateTool(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Xoay trang PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="rt-file" accept="application/pdf" class="input-file" />
        <button id="rt-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <button id="rt-all-90" class="btn btn-soft" disabled>Xoay tất cả +90°</button>
        <button id="rt-all-180" class="btn btn-soft" disabled>Xoay tất cả 180°</button>
        <button id="rt-run" class="btn btn-primary" disabled>Lưu PDF đã xoay</button>
      </div>
      <p id="rt-status" class="status-text">Nhấn vào từng trang để xoay 90° hoặc dùng nút xoay tất cả.</p>
      <div id="rt-grid" class="thumb-grid"></div>
    </div>
  `;
  let pdfBytes = null;
  let rotations = [];
  const grid = container.querySelector('#rt-grid');
  const statusEl = container.querySelector('#rt-status');
  const btns = [container.querySelector('#rt-all-90'), container.querySelector('#rt-all-180'), container.querySelector('#rt-run')];

  async function load(bytes, name) {
    pdfBytes = bytes;
    const jsDoc = await loadPdfJsDoc(bytes);
    rotations = new Array(jsDoc.numPages).fill(0);
    btns.forEach((b) => (b.disabled = false));
    grid.innerHTML = '';
    for (let p = 1; p <= jsDoc.numPages; p++) {
      const { canvas } = await renderPageToCanvas(jsDoc, p, 0.35);
      const card = document.createElement('div');
      card.className = 'thumb-card clickable';
      const wrap = document.createElement('div');
      wrap.className = 'thumb-rot-wrap';
      wrap.appendChild(canvas);
      const lbl = document.createElement('span');
      lbl.textContent = `Trang ${p} (0°)`;
      card.appendChild(wrap);
      card.appendChild(lbl);
      card.addEventListener('click', () => {
        rotations[p - 1] = (rotations[p - 1] + 90) % 360;
        canvas.style.transform = `rotate(${rotations[p - 1]}deg)`;
        lbl.textContent = `Trang ${p} (${rotations[p - 1]}°)`;
      });
      grid.appendChild(card);
    }
    statusEl.textContent = `Đã nạp "${name}" (${jsDoc.numPages} trang). Click vào từng trang để xoay.`;
  }

  function applyAll(delta) {
    Array.from(grid.children).forEach((card, idx) => {
      rotations[idx] = (rotations[idx] + delta) % 360;
      const canvas = card.querySelector('canvas');
      const lbl = card.querySelector('span');
      if (canvas) canvas.style.transform = `rotate(${rotations[idx]}deg)`;
      if (lbl) lbl.textContent = `Trang ${idx + 1} (${rotations[idx]}°)`;
    });
  }

  container.querySelector('#rt-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#rt-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu xoay trang'), 'Mau_xoay.pdf');
  });
  container.querySelector('#rt-all-90').addEventListener('click', () => applyAll(90));
  container.querySelector('#rt-all-180').addEventListener('click', () => applyAll(180));
  container.querySelector('#rt-run').addEventListener('click', async () => {
    const { PDFDocument, degrees } = getPDFLib();
    const doc = await PDFDocument.load(pdfBytes);
    doc.getPages().forEach((page, i) => {
      const cur = page.getRotation().angle || 0;
      page.setRotation(degrees((cur + rotations[i]) % 360));
    });
    const out = await doc.save();
    downloadBytes(out, 'Rotated_SmartPDF.pdf');
    statusEl.textContent = 'Đã xuất PDF sau khi xoay!';
  });
}

// ---------------------------------------------------------------------------
// 5. XÓA TRANG PDF (DELETE PAGES)
// ---------------------------------------------------------------------------
function renderDeleteTool(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Xóa trang khỏi PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="dl-file" accept="application/pdf" class="input-file" />
        <button id="dl-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <input type="text" id="dl-range" class="input" style="max-width:220px" placeholder="Hoặc nhập trang xóa: 2, 4-5" />
        <button id="dl-run" class="btn btn-primary" disabled>Xóa & Tải PDF</button>
      </div>
      <p id="dl-status" class="status-text">Click vào trang trên lưới để đánh dấu xóa (màu đỏ).</p>
      <div id="dl-grid" class="thumb-grid"></div>
    </div>
  `;
  let pdfBytes = null;
  let numPages = 0;
  const toDelete = new Set();
  const grid = container.querySelector('#dl-grid');
  const rangeInp = container.querySelector('#dl-range');
  const runBtn = container.querySelector('#dl-run');
  const statusEl = container.querySelector('#dl-status');

  function syncCards() {
    Array.from(grid.children).forEach((card, idx) => {
      card.classList.toggle('marked-delete', toDelete.has(idx + 1));
    });
    const sorted = Array.from(toDelete).sort((a, b) => a - b);
    rangeInp.value = sorted.join(', ');
    statusEl.textContent = `Đang đánh dấu xóa ${sorted.length}/${numPages} trang.`;
  }

  async function load(bytes, name) {
    pdfBytes = bytes;
    toDelete.clear();
    const jsDoc = await loadPdfJsDoc(bytes);
    numPages = jsDoc.numPages;
    runBtn.disabled = false;
    grid.innerHTML = '';
    for (let p = 1; p <= numPages; p++) {
      const { canvas } = await renderPageToCanvas(jsDoc, p, 0.35);
      const card = document.createElement('div');
      card.className = 'thumb-card clickable';
      card.appendChild(canvas);
      card.insertAdjacentHTML('beforeend', `<span>Trang ${p}</span>`);
      card.addEventListener('click', () => {
        if (toDelete.has(p)) toDelete.delete(p);
        else toDelete.add(p);
        syncCards();
      });
      grid.appendChild(card);
    }
    statusEl.textContent = `Đã nạp "${name}" (${numPages} trang). Chọn trang cần xóa.`;
  }

  rangeInp.addEventListener('change', () => {
    toDelete.clear();
    parsePageRanges(rangeInp.value, numPages).forEach((p) => toDelete.add(p));
    syncCards();
  });
  container.querySelector('#dl-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#dl-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu xóa trang'), 'Mau_xoa_trang.pdf');
  });
  runBtn.addEventListener('click', async () => {
    const keepIndices = [];
    for (let p = 1; p <= numPages; p++) {
      if (!toDelete.has(p)) keepIndices.push(p - 1);
    }
    if (!keepIndices.length) {
      statusEl.textContent = 'Không thể xóa hết toàn bộ các trang!';
      return;
    }
    const { PDFDocument } = getPDFLib();
    const src = await PDFDocument.load(pdfBytes);
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(src, keepIndices);
    copied.forEach((p) => outDoc.addPage(p));
    downloadBytes(await outDoc.save(), 'DeletedPages_SmartPDF.pdf');
    statusEl.textContent = `Đã xuất PDF mới còn lại ${keepIndices.length} trang.`;
  });
}

// ---------------------------------------------------------------------------
// 6. CẮT TRANG PDF (CROP)
// ---------------------------------------------------------------------------
function renderCropTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Cắt Lề Trang PDF (Crop)</h3>
        <input type="file" id="cr-file" accept="application/pdf" class="input-file" />
        <button id="cr-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>
        <div class="field" style="margin-top:10px">
          <label>Cắt lề Trên (%): <span id="cr-t-v">5%</span></label>
          <input type="range" id="cr-t" min="0" max="40" value="5" />
        </div>
        <div class="field">
          <label>Cắt lề Dưới (%): <span id="cr-b-v">5%</span></label>
          <input type="range" id="cr-b" min="0" max="40" value="5" />
        </div>
        <div class="field">
          <label>Cắt lề Trái (%): <span id="cr-l-v">5%</span></label>
          <input type="range" id="cr-l" min="0" max="40" value="5" />
        </div>
        <div class="field">
          <label>Cắt lề Phải (%): <span id="cr-r-v">5%</span></label>
          <input type="range" id="cr-r" min="0" max="40" value="5" />
        </div>
        <label class="check"><input type="checkbox" id="cr-all" checked /> Áp dụng cho tất cả trang</label>
        <div class="toolbar-row" style="margin-top:10px">
          <button id="cr-prev" class="btn btn-soft btn-sm" disabled>◀ Trang</button>
          <span id="cr-page-lbl">0/0</span>
          <button id="cr-next" class="btn btn-soft btn-sm" disabled>Trang ▶</button>
        </div>
        <button id="cr-run" class="btn btn-primary" style="width:100%;margin-top:10px" disabled>Cắt & Tải PDF</button>
        <p id="cr-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <div class="crop-wrap">
          <canvas id="cr-canvas"></canvas>
          <div id="cr-overlay" class="crop-box"></div>
        </div>
      </section>
    </div>
  `;
  let pdfBytes = null;
  let jsDoc = null;
  let curPage = 1;
  const sT = container.querySelector('#cr-t');
  const sB = container.querySelector('#cr-b');
  const sL = container.querySelector('#cr-l');
  const sR = container.querySelector('#cr-r');
  const overlay = container.querySelector('#cr-overlay');
  const canvas = container.querySelector('#cr-canvas');
  const statusEl = container.querySelector('#cr-status');
  const pageLbl = container.querySelector('#cr-page-lbl');
  const runBtn = container.querySelector('#cr-run');
  const prevBtn = container.querySelector('#cr-prev');
  const nextBtn = container.querySelector('#cr-next');

  function updateOverlay() {
    container.querySelector('#cr-t-v').textContent = `${sT.value}%`;
    container.querySelector('#cr-b-v').textContent = `${sB.value}%`;
    container.querySelector('#cr-l-v').textContent = `${sL.value}%`;
    container.querySelector('#cr-r-v').textContent = `${sR.value}%`;
    overlay.style.top = `${sT.value}%`;
    overlay.style.bottom = `${sB.value}%`;
    overlay.style.left = `${sL.value}%`;
    overlay.style.right = `${sR.value}%`;
  }
  [sT, sB, sL, sR].forEach((s) => s.addEventListener('input', updateOverlay));
  updateOverlay();

  async function drawPage() {
    if (!jsDoc) return;
    await renderPageToCanvas(jsDoc, curPage, 1.1, canvas);
    pageLbl.textContent = `${curPage}/${jsDoc.numPages}`;
  }

  async function load(bytes, name) {
    pdfBytes = bytes;
    jsDoc = await loadPdfJsDoc(bytes);
    curPage = 1;
    [runBtn, prevBtn, nextBtn].forEach((b) => (b.disabled = false));
    await drawPage();
    statusEl.textContent = `Đã nạp "${name}" (${jsDoc.numPages} trang).`;
  }

  container.querySelector('#cr-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#cr-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu cắt trang'), 'Mau_crop.pdf');
  });
  prevBtn.addEventListener('click', () => {
    if (curPage > 1) {
      curPage--;
      drawPage();
    }
  });
  nextBtn.addEventListener('click', () => {
    if (jsDoc && curPage < jsDoc.numPages) {
      curPage++;
      drawPage();
    }
  });
  runBtn.addEventListener('click', async () => {
    const t = Number(sT.value) / 100;
    const b = Number(sB.value) / 100;
    const l = Number(sL.value) / 100;
    const r = Number(sR.value) / 100;
    if (t + b >= 0.9 || l + r >= 0.9) {
      statusEl.textContent = 'Vùng cắt quá nhỏ!';
      return;
    }
    const { PDFDocument } = getPDFLib();
    const doc = await PDFDocument.load(pdfBytes);
    const applyAll = container.querySelector('#cr-all').checked;
    doc.getPages().forEach((page, idx) => {
      if (!applyAll && idx + 1 !== curPage) return;
      const { width, height } = page.getSize();
      const x = width * l;
      const y = height * b;
      const w = width * (1 - l - r);
      const h = height * (1 - t - b);
      page.setCropBox(x, y, w, h);
      page.setMediaBox(x, y, w, h);
    });
    downloadBytes(await doc.save(), 'Cropped_SmartPDF.pdf');
    statusEl.textContent = 'Đã cắt trang và tải PDF!';
  });
}
