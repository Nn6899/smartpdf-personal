// Annotate & Mark PDF Tools: Watermark, Stamp + Page Numbers, Sign, Redact

import {
  createDemoPdfBytes,
  downloadBytes,
  getPDFLib,
  loadPdfJsDoc,
  readFileBytes,
  renderPageToCanvas,
  renderTextToPngBytes,
} from '../utils/pdfCore.js';

export function renderAnnotateTool(toolId, container) {
  switch (toolId) {
    case 'watermark-pdf':
      return renderWatermarkTool(container);
    case 'stamp-pdf':
      return renderStampTool(container);
    case 'sign-pdf':
      return renderSignTool(container);
    case 'redact-pdf':
      return renderRedactTool(container);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 7. ĐÓNG DẤU CHỮ MỜ (WATERMARK PDF)
// ---------------------------------------------------------------------------
function renderWatermarkTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Đóng dấu chữ mờ (Watermark)</h3>
        <input type="file" id="wm-file" accept="application/pdf" class="input-file" />
        <button id="wm-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>
        <div class="field" style="margin-top:10px">
          <label>Nội dung chữ mờ (hỗ trợ Tiếng Việt)</label>
          <input type="text" id="wm-text" class="input" value="TÀI LIỆU NỘI BỘ" />
        </div>
        <div class="row-2">
          <div class="field">
            <label>Màu chữ</label>
            <input type="color" id="wm-color" class="input" value="#2563eb" style="height:38px;padding:2px" />
          </div>
          <div class="field">
            <label>Kiểu bố cục</label>
            <select id="wm-layout" class="input">
              <option value="center">Chính giữa trang</option>
              <option value="tile">Lát lặp toàn trang</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Cỡ chữ: <span id="wm-sz-v">42</span>px</label>
          <input type="range" id="wm-sz" min="18" max="96" value="42" />
        </div>
        <div class="field">
          <label>Độ mờ (Opacity): <span id="wm-op-v">25%</span></label>
          <input type="range" id="wm-op" min="5" max="85" value="25" />
        </div>
        <div class="field">
          <label>Góc xoay: <span id="wm-ang-v">-35°</span></label>
          <input type="range" id="wm-ang" min="-90" max="90" value="-35" />
        </div>
        <button id="wm-run" class="btn btn-primary" style="width:100%;margin-top:8px" disabled>Áp dụng & Tải PDF</button>
        <p id="wm-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <canvas id="wm-preview"></canvas>
      </section>
    </div>
  `;
  let pdfBytes = null;
  let jsDoc = null;
  let baseCanvas = document.createElement('canvas');
  const preview = container.querySelector('#wm-preview');
  const runBtn = container.querySelector('#wm-run');
  const statusEl = container.querySelector('#wm-status');

  const controls = ['wm-text', 'wm-color', 'wm-layout', 'wm-sz', 'wm-op', 'wm-ang'].map((id) => container.querySelector('#' + id));

  function updatePreview() {
    container.querySelector('#wm-sz-v').textContent = controls[3].value;
    container.querySelector('#wm-op-v').textContent = `${controls[4].value}%`;
    container.querySelector('#wm-ang-v').textContent = `${controls[5].value}°`;
    if (!baseCanvas.width) return;

    preview.width = baseCanvas.width;
    preview.height = baseCanvas.height;
    const ctx = preview.getContext('2d');
    ctx.drawImage(baseCanvas, 0, 0);

    const txt = controls[0].value || '';
    const color = controls[1].value;
    const layout = controls[2].value;
    const sz = Number(controls[3].value);
    const op = Number(controls[4].value) / 100;
    const ang = (Number(controls[5].value) * Math.PI) / 180;

    ctx.save();
    ctx.globalAlpha = op;
    ctx.fillStyle = color;
    ctx.font = `bold ${sz}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (layout === 'center') {
      ctx.translate(preview.width / 2, preview.height / 2);
      ctx.rotate(ang);
      ctx.fillText(txt, 0, 0);
    } else {
      const stepX = Math.max(180, sz * 5);
      const stepY = Math.max(140, sz * 3.5);
      for (let y = 80; y < preview.height; y += stepY) {
        for (let x = 80; x < preview.width; x += stepX) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillText(txt, 0, 0);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  controls.forEach((c) => c.addEventListener('input', updatePreview));

  async function load(bytes, name) {
    pdfBytes = bytes;
    jsDoc = await loadPdfJsDoc(bytes);
    await renderPageToCanvas(jsDoc, 1, 1.0, baseCanvas);
    runBtn.disabled = false;
    updatePreview();
    statusEl.textContent = `Đã nạp "${name}" (${jsDoc.numPages} trang).`;
  }

  container.querySelector('#wm-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#wm-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu Watermark'), 'Mau_watermark.pdf');
  });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes) return;
    const { PDFDocument, degrees } = getPDFLib();
    const doc = await PDFDocument.load(pdfBytes);
    const txt = controls[0].value || 'WATERMARK';
    const color = controls[1].value;
    const layout = controls[2].value;
    const sz = Number(controls[3].value);
    const op = Number(controls[4].value) / 100;
    const angDeg = -Number(controls[5].value); // PDF y-axis points up

    const png = await renderTextToPngBytes(txt, { fontSize: sz * 2, color, bold: true });
    const img = await doc.embedPng(png.bytes);
    const drawW = png.width / 2;
    const drawH = png.height / 2;

    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      if (layout === 'center') {
        const rad = (angDeg * Math.PI) / 180;
        const cx = width / 2;
        const cy = height / 2;
        page.drawImage(img, {
          x: cx - (drawW / 2) * Math.cos(rad) + (drawH / 2) * Math.sin(rad),
          y: cy - (drawW / 2) * Math.sin(rad) - (drawH / 2) * Math.cos(rad),
          width: drawW,
          height: drawH,
          rotate: degrees(angDeg),
          opacity: op,
        });
      } else {
        const stepX = Math.max(180, sz * 5);
        const stepY = Math.max(140, sz * 3.5);
        for (let y = 70; y < height; y += stepY) {
          for (let x = 70; x < width; x += stepX) {
            page.drawImage(img, {
              x,
              y,
              width: drawW * 0.75,
              height: drawH * 0.75,
              rotate: degrees(angDeg),
              opacity: op,
            });
          }
        }
      }
    }
    downloadBytes(await doc.save(), 'Watermarked_SmartPDF.pdf');
    statusEl.textContent = 'Đã đóng dấu chữ mờ và tải PDF!';
  });
}

// ---------------------------------------------------------------------------
// 8. ĐÓNG DẤU MỘC & ĐÁNH SỐ TRANG (STAMP PDF)
// ---------------------------------------------------------------------------
function renderStampTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Đóng dấu mộc & Số trang PDF</h3>
        <input type="file" id="st-file" accept="application/pdf" class="input-file" />
        <button id="st-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>
        <div class="field" style="margin-top:10px">
          <label>Mẫu dấu mộc</label>
          <select id="st-preset" class="input">
            <option value="ĐÃ DUYỆT">ĐÃ DUYỆT</option>
            <option value="BẢO MẬT">BẢO MẬT</option>
            <option value="BẢN SAO Y">BẢN SAO Y</option>
            <option value="KHẨN">KHẨN</option>
            <option value="CUSTOM">Tự nhập nội dung...</option>
          </select>
        </div>
        <div class="field">
          <label>Nội dung trên con dấu</label>
          <input type="text" id="st-text" class="input" value="ĐÃ DUYỆT" />
        </div>
        <div class="row-2">
          <div class="field">
            <label>Kiểu khung dấu</label>
            <select id="st-shape" class="input">
              <option value="rect">Dấu chữ nhật</option>
              <option value="circle">Dấu tròn</option>
            </select>
          </div>
          <div class="field">
            <label>Màu mực</label>
            <input type="color" id="st-color" class="input" value="#dc2626" style="height:38px;padding:2px" />
          </div>
        </div>
        <div class="row-2">
          <div class="field">
            <label>Vị trí đặt dấu</label>
            <select id="st-pos" class="input">
              <option value="top-right">Góc trên phải</option>
              <option value="top-left">Góc trên trái</option>
              <option value="bottom-right">Góc dưới phải</option>
              <option value="center">Chính giữa</option>
            </select>
          </div>
          <div class="field">
            <label>Kèm ngày tháng</label>
            <select id="st-date" class="input">
              <option value="yes">Có (ngày hôm nay)</option>
              <option value="no">Không</option>
            </select>
          </div>
        </div>
        <label class="check"><input type="checkbox" id="st-pagenum" checked /> Tự động đánh số trang (Trang X/N ở chân trang)</label>
        <button id="st-run" class="btn btn-primary" style="width:100%;margin-top:10px" disabled>Đóng dấu & Tải PDF</button>
        <p id="st-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <div id="st-stamp-preview" class="stamp-preview-box"></div>
      </section>
    </div>
  `;
  let pdfBytes = null;
  const presetEl = container.querySelector('#st-preset');
  const textEl = container.querySelector('#st-text');
  const shapeEl = container.querySelector('#st-shape');
  const colorEl = container.querySelector('#st-color');
  const dateEl = container.querySelector('#st-date');
  const previewBox = container.querySelector('#st-stamp-preview');
  const runBtn = container.querySelector('#st-run');
  const statusEl = container.querySelector('#st-status');

  presetEl.addEventListener('change', () => {
    if (presetEl.value !== 'CUSTOM') textEl.value = presetEl.value;
    refreshStampPreview();
  });

  async function refreshStampPreview() {
    const today = new Date().toLocaleDateString('vi-VN');
    const txt = dateEl.value === 'yes' ? `${textEl.value}\n${today}` : textEl.value;
    const png = await renderTextToPngBytes(txt, {
      fontSize: 28,
      color: colorEl.value,
      borderStyle: shapeEl.value,
      padding: 18,
    });
    const url = URL.createObjectURL(new Blob([png.bytes], { type: 'image/png' }));
    previewBox.innerHTML = `<img src="${url}" alt="Xem trước con dấu" style="max-width:260px" /><p class="muted" style="margin-top:10px">Xem trước con dấu sẽ đóng lên PDF</p>`;
  }
  [textEl, shapeEl, colorEl, dateEl].forEach((el) => el.addEventListener('input', refreshStampPreview));
  refreshStampPreview();

  async function load(bytes, name) {
    pdfBytes = bytes;
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}". Sẵn sàng đóng dấu.`;
  }

  container.querySelector('#st-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#st-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu đóng dấu'), 'Mau_dong_dau.pdf');
  });

  runBtn.addEventListener('click', async () => {
    const { PDFDocument, degrees } = getPDFLib();
    const doc = await PDFDocument.load(pdfBytes);
    const today = new Date().toLocaleDateString('vi-VN');
    const txt = dateEl.value === 'yes' ? `${textEl.value}\n${today}` : textEl.value;
    const png = await renderTextToPngBytes(txt, {
      fontSize: 30,
      color: colorEl.value,
      borderStyle: shapeEl.value,
      padding: 20,
    });
    const stampImg = await doc.embedPng(png.bytes);
    const w = png.width * 0.45;
    const h = png.height * 0.45;
    const pos = container.querySelector('#st-pos').value;
    const addPageNum = container.querySelector('#st-pagenum').checked;
    const pages = doc.getPages();

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      const { width, height } = page.getSize();
      let x = width - w - 36;
      let y = height - h - 36;
      if (pos === 'top-left') { x = 36; y = height - h - 36; }
      else if (pos === 'bottom-right') { x = width - w - 36; y = 42; }
      else if (pos === 'center') { x = (width - w) / 2; y = (height - h) / 2; }

      page.drawImage(stampImg, { x, y, width: w, height: h, rotate: degrees(-6), opacity: 0.9 });

      if (addPageNum) {
        const numPng = await renderTextToPngBytes(`Trang ${i + 1} / ${pages.length}`, {
          fontSize: 22,
          color: '#475569',
          bold: false,
          padding: 4,
        });
        const nImg = await doc.embedPng(numPng.bytes);
        const nw = numPng.width * 0.48;
        const nh = numPng.height * 0.48;
        page.drawImage(nImg, { x: (width - nw) / 2, y: 14, width: nw, height: nh });
      }
    }
    downloadBytes(await doc.save(), 'Stamped_SmartPDF.pdf');
    statusEl.textContent = 'Đã đóng dấu mộc và xuất PDF!';
  });
}

// ---------------------------------------------------------------------------
// 9. KÝ TÊN PDF (SIGN PDF)
// ---------------------------------------------------------------------------
function renderSignTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Ký Tên Trực Tiếp Lên PDF</h3>
        <input type="file" id="sg-file" accept="application/pdf" class="input-file" />
        <button id="sg-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>

        <div class="field" style="margin-top:10px">
          <label>1. Tạo chữ ký (vẽ tay hoặc gõ chữ)</label>
          <div class="row-2">
            <select id="sg-mode" class="input">
              <option value="draw">Vẽ tay bằng chuột</option>
              <option value="type">Gõ chữ ký thư pháp</option>
              <option value="image">Tải ảnh chữ ký PNG/JPG</option>
            </select>
            <input type="color" id="sg-color" class="input" value="#1d4ed8" style="height:38px;padding:2px" />
          </div>
        </div>

        <div id="sg-draw-box">
          <canvas id="sg-pad" width="320" height="120" class="sig-pad"></canvas>
          <button id="sg-clear" class="btn btn-soft btn-xs" style="margin-top:4px">Xóa vẽ lại</button>
        </div>
        <div id="sg-type-box" style="display:none">
          <input type="text" id="sg-typed" class="input" placeholder="Nhập họ tên chữ ký..." value="Nguyễn Văn An" />
        </div>
        <div id="sg-img-box" style="display:none">
          <input type="file" id="sg-img-file" accept="image/*" class="input-file" />
        </div>

        <div class="field" style="margin-top:8px">
          <label>Kích thước chữ ký: <span id="sg-sz-v">150</span>px</label>
          <input type="range" id="sg-sz" min="70" max="280" value="150" />
        </div>

        <div class="toolbar-row">
          <button id="sg-prev" class="btn btn-soft btn-sm" disabled>◀ Trang</button>
          <span id="sg-page-lbl">0/0</span>
          <button id="sg-next" class="btn btn-soft btn-sm" disabled>Trang ▶</button>
        </div>

        <p class="muted" style="font-size:12px;margin:8px 0">👉 Click vào vị trí bất kỳ trên trang PDF bên phải để đặt chữ ký.</p>
        <button id="sg-run" class="btn btn-primary" style="width:100%" disabled>Xuất PDF Đã Ký</button>
        <p id="sg-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <div class="crop-wrap">
          <canvas id="sg-canvas" style="cursor:crosshair"></canvas>
        </div>
      </section>
    </div>
  `;

  let pdfBytes = null;
  let jsDoc = null;
  let curPage = 1;
  let baseCanvas = document.createElement('canvas');
  let sigPngBytes = null;
  let sigAspect = 2.6;
  let placedSig = null; // { pageNum, xRatio, yRatio, wRatio }

  const pad = container.querySelector('#sg-pad');
  const pctx = pad.getContext('2d');
  const canvas = container.querySelector('#sg-canvas');
  const modeEl = container.querySelector('#sg-mode');
  const colorEl = container.querySelector('#sg-color');
  const szEl = container.querySelector('#sg-sz');
  const runBtn = container.querySelector('#sg-run');
  const statusEl = container.querySelector('#sg-status');

  let drawing = false;
  pad.addEventListener('mousedown', (e) => {
    drawing = true;
    pctx.beginPath();
    pctx.moveTo(e.offsetX, e.offsetY);
  });
  pad.addEventListener('mousemove', (e) => {
    if (!drawing) return;
    pctx.strokeStyle = colorEl.value;
    pctx.lineWidth = 3;
    pctx.lineCap = 'round';
    pctx.lineTo(e.offsetX, e.offsetY);
    pctx.stroke();
  });
  window.addEventListener('mouseup', async () => {
    if (drawing) {
      drawing = false;
      await captureSignature();
      drawPageOverlay();
    }
  });

  container.querySelector('#sg-clear').addEventListener('click', () => {
    pctx.clearRect(0, 0, pad.width, pad.height);
    sigPngBytes = null;
    drawPageOverlay();
  });

  modeEl.addEventListener('change', async () => {
    container.querySelector('#sg-draw-box').style.display = modeEl.value === 'draw' ? 'block' : 'none';
    container.querySelector('#sg-type-box').style.display = modeEl.value === 'type' ? 'block' : 'none';
    container.querySelector('#sg-img-box').style.display = modeEl.value === 'image' ? 'block' : 'none';
    await captureSignature();
    drawPageOverlay();
  });

  container.querySelector('#sg-typed').addEventListener('input', async () => {
    await captureSignature();
    drawPageOverlay();
  });

  container.querySelector('#sg-img-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      // Auto remove near-white background
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) d[i + 3] = 0;
      }
      ctx.putImageData(id, 0, 0);
      sigAspect = c.width / Math.max(1, c.height);
      const url = c.toDataURL('image/png');
      sigPngBytes = Uint8Array.from(atob(url.split(',')[1]), (ch) => ch.charCodeAt(0));
      drawPageOverlay();
    };
    img.src = URL.createObjectURL(f);
  });

  async function captureSignature() {
    if (modeEl.value === 'draw') {
      const url = pad.toDataURL('image/png');
      sigPngBytes = Uint8Array.from(atob(url.split(',')[1]), (ch) => ch.charCodeAt(0));
      sigAspect = pad.width / pad.height;
    } else if (modeEl.value === 'type') {
      const png = await renderTextToPngBytes(container.querySelector('#sg-typed').value || 'Chữ ký', {
        fontSize: 48,
        color: colorEl.value,
        fontFamily: 'Georgia, "Times New Roman", serif',
        italic: true,
        bold: true,
        padding: 12,
      });
      sigPngBytes = png.bytes;
      sigAspect = png.width / Math.max(1, png.height);
    }
  }

  function drawPageOverlay() {
    if (!baseCanvas.width) return;
    canvas.width = baseCanvas.width;
    canvas.height = baseCanvas.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(baseCanvas, 0, 0);
    if (placedSig && placedSig.pageNum === curPage && sigPngBytes) {
      const img = new Image();
      img.onload = () => {
        const w = Number(szEl.value);
        const h = w / sigAspect;
        const x = placedSig.xRatio * canvas.width - w / 2;
        const y = placedSig.yRatio * canvas.height - h / 2;
        ctx.drawImage(img, x, y, w, h);
        ctx.strokeStyle = '#2563eb';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x, y, w, h);
      };
      img.src = URL.createObjectURL(new Blob([sigPngBytes], { type: 'image/png' }));
    }
  }

  szEl.addEventListener('input', () => {
    container.querySelector('#sg-sz-v').textContent = szEl.value;
    drawPageOverlay();
  });

  canvas.addEventListener('click', async (e) => {
    if (!jsDoc) return;
    if (!sigPngBytes) await captureSignature();
    const rect = canvas.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const yRatio = (e.clientY - rect.top) / rect.height;
    placedSig = { pageNum: curPage, xRatio, yRatio };
    runBtn.disabled = false;
    drawPageOverlay();
    statusEl.textContent = `Đã đặt chữ ký ở trang ${curPage}. Bấm "Xuất PDF Đã Ký" để lưu.`;
  });

  async function renderCur() {
    await renderPageToCanvas(jsDoc, curPage, 1.0, baseCanvas);
    container.querySelector('#sg-page-lbl').textContent = `${curPage}/${jsDoc.numPages}`;
    drawPageOverlay();
  }

  async function load(bytes, name) {
    pdfBytes = bytes;
    jsDoc = await loadPdfJsDoc(bytes);
    curPage = 1;
    container.querySelector('#sg-prev').disabled = false;
    container.querySelector('#sg-next').disabled = false;
    await renderCur();
    statusEl.textContent = `Đã nạp "${name}". Vẽ/nhập chữ ký rồi click lên trang để đặt.`;
  }

  container.querySelector('#sg-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#sg-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Hợp đồng mẫu ký tên'), 'Mau_ky_ten.pdf');
  });
  container.querySelector('#sg-prev').addEventListener('click', () => { if (curPage > 1) { curPage--; renderCur(); } });
  container.querySelector('#sg-next').addEventListener('click', () => { if (jsDoc && curPage < jsDoc.numPages) { curPage++; renderCur(); } });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes || !placedSig || !sigPngBytes) return;
    const { PDFDocument } = getPDFLib();
    const doc = await PDFDocument.load(pdfBytes);
    const img = await doc.embedPng(sigPngBytes);
    const page = doc.getPage(placedSig.pageNum - 1);
    const { width, height } = page.getSize();
    const w = (Number(szEl.value) / canvas.width) * width;
    const h = w / sigAspect;
    const x = placedSig.xRatio * width - w / 2;
    const y = (1 - placedSig.yRatio) * height - h / 2;
    page.drawImage(img, { x, y, width: w, height: h });
    downloadBytes(await doc.save(), 'Signed_SmartPDF.pdf');
    statusEl.textContent = 'Đã xuất file PDF đã ký!';
  });
}

// ---------------------------------------------------------------------------
// 10. CHE THÔNG TIN NHẠY CẢM (REDACT PDF — FLATTENED PERMANENT)
// ---------------------------------------------------------------------------
function renderRedactTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Che thông tin nhạy cảm (Redact)</h3>
        <input type="file" id="rd-file" accept="application/pdf" class="input-file" />
        <button id="rd-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>
        <div class="field" style="margin-top:10px">
          <label>Màu che</label>
          <select id="rd-color" class="input">
            <option value="#000000">Đen (Bảo mật)</option>
            <option value="#ffffff">Trắng (Xóa vùng)</option>
          </select>
        </div>
        <div class="toolbar-row">
          <button id="rd-prev" class="btn btn-soft btn-sm" disabled>◀ Trang</button>
          <span id="rd-page-lbl">0/0</span>
          <button id="rd-next" class="btn btn-soft btn-sm" disabled>Trang ▶</button>
        </div>
        <button id="rd-undo" class="btn btn-soft btn-sm" style="width:100%;margin-top:8px" disabled>Hoàn tác vùng che trang này</button>
        <p class="muted" style="font-size:12px;margin:8px 0">👉 Kéo chuột trên trang bên phải để khoanh vùng cần che vĩnh viễn.</p>
        <button id="rd-run" class="btn btn-primary" style="width:100%" disabled>Áp dụng Che & Tải PDF</button>
        <p id="rd-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <div class="crop-wrap">
          <canvas id="rd-canvas" style="cursor:crosshair"></canvas>
        </div>
      </section>
    </div>
  `;

  let pdfBytes = null;
  let jsDoc = null;
  let curPage = 1;
  let baseCanvas = document.createElement('canvas');
  const boxesByPage = new Map(); // pageNum -> [{x,y,w,h} ratios]
  let dragStart = null;
  let liveBox = null;

  const canvas = container.querySelector('#rd-canvas');
  const colorEl = container.querySelector('#rd-color');
  const runBtn = container.querySelector('#rd-run');
  const undoBtn = container.querySelector('#rd-undo');
  const statusEl = container.querySelector('#rd-status');

  function drawOverlay() {
    if (!baseCanvas.width) return;
    canvas.width = baseCanvas.width;
    canvas.height = baseCanvas.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(baseCanvas, 0, 0);
    const boxes = boxesByPage.get(curPage) || [];
    ctx.fillStyle = colorEl.value;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    for (const b of boxes) {
      ctx.fillRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
      ctx.strokeRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
    }
    if (liveBox) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillRect(liveBox.x * canvas.width, liveBox.y * canvas.height, liveBox.w * canvas.width, liveBox.h * canvas.height);
      ctx.restore();
    }
  }

  canvas.addEventListener('mousedown', (e) => {
    if (!jsDoc) return;
    const r = canvas.getBoundingClientRect();
    dragStart = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  });
  canvas.addEventListener('mousemove', (e) => {
    if (!dragStart) return;
    const r = canvas.getBoundingClientRect();
    const cx = (e.clientX - r.left) / r.width;
    const cy = (e.clientY - r.top) / r.height;
    liveBox = {
      x: Math.min(dragStart.x, cx),
      y: Math.min(dragStart.y, cy),
      w: Math.abs(cx - dragStart.x),
      h: Math.abs(cy - dragStart.y),
    };
    drawOverlay();
  });
  window.addEventListener('mouseup', () => {
    if (dragStart && liveBox && liveBox.w > 0.01 && liveBox.h > 0.01) {
      const arr = boxesByPage.get(curPage) || [];
      arr.push(liveBox);
      boxesByPage.set(curPage, arr);
      runBtn.disabled = false;
      undoBtn.disabled = false;
    }
    dragStart = null;
    liveBox = null;
    drawOverlay();
  });

  undoBtn.addEventListener('click', () => {
    const arr = boxesByPage.get(curPage) || [];
    arr.pop();
    drawOverlay();
  });

  async function renderCur() {
    await renderPageToCanvas(jsDoc, curPage, 1.05, baseCanvas);
    container.querySelector('#rd-page-lbl').textContent = `${curPage}/${jsDoc.numPages}`;
    drawOverlay();
  }

  async function load(bytes, name) {
    pdfBytes = bytes;
    boxesByPage.clear();
    jsDoc = await loadPdfJsDoc(bytes);
    curPage = 1;
    container.querySelector('#rd-prev').disabled = false;
    container.querySelector('#rd-next').disabled = false;
    await renderCur();
    statusEl.textContent = `Đã nạp "${name}". Kéo khoanh vùng che đen bảo mật.`;
  }

  container.querySelector('#rd-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#rd-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu bảo mật Redact'), 'Mau_redact.pdf');
  });
  container.querySelector('#rd-prev').addEventListener('click', () => { if (curPage > 1) { curPage--; renderCur(); } });
  container.querySelector('#rd-next').addEventListener('click', () => { if (jsDoc && curPage < jsDoc.numPages) { curPage++; renderCur(); } });

  runBtn.addEventListener('click', async () => {
    const { PDFDocument } = getPDFLib();
    const outDoc = await PDFDocument.create();
    // Flatten pages with redaction boxes onto high-res raster so sensitive text cannot be copied!
    for (let p = 1; p <= jsDoc.numPages; p++) {
      statusEl.textContent = `Đang xử lý bảo mật trang ${p}/${jsDoc.numPages}...`;
      const page = await jsDoc.getPage(p);
      const origVp = page.getViewport({ scale: 1 });
      const { canvas: c } = await renderPageToCanvas(jsDoc, p, 2.0);
      const boxes = boxesByPage.get(p) || [];
      if (boxes.length) {
        const ctx = c.getContext('2d');
        ctx.fillStyle = colorEl.value;
        for (const b of boxes) {
          ctx.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
        }
      }
      const jpgUrl = c.toDataURL('image/jpeg', 0.92);
      const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (ch) => ch.charCodeAt(0));
      const img = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([origVp.width, origVp.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    downloadBytes(await outDoc.save(), 'Redacted_SmartPDF.pdf');
    statusEl.textContent = 'Đã che thông tin vĩnh viễn và tải PDF!';
  });
}
