// Convert & Extract PDF Tools: Images->PDF, PDF->Images, PDF->Word, PDF->Excel, Grayscale, OCR

import { callAI } from '../utils/aiClient.js';
import { buildCsvBlob, buildDocxBlob, buildXlsxBlob } from '../utils/officeExport.js';
import {
  createDemoPdfBytes,
  downloadBytes,
  extractStructuredPages,
  getPDFLib,
  loadPdfJsDoc,
  readFileBytes,
  renderPageToCanvas,
} from '../utils/pdfCore.js';

export function renderConvertTool(toolId, container) {
  switch (toolId) {
    case 'images-to-pdf':
      return renderImagesToPdf(container);
    case 'pdf-to-images':
      return renderPdfToImages(container);
    case 'pdf-to-word':
      return renderPdfToWord(container);
    case 'pdf-to-excel':
      return renderPdfToExcel(container);
    case 'grayscale-pdf':
      return renderGrayscalePdf(container);
    case 'ocr-pdf':
      return renderOcrPdf(container);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 11. ẢNH SANG PDF (IMAGES TO PDF)
// ---------------------------------------------------------------------------
function renderImagesToPdf(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Chuyển nhiều Ảnh (JPG, PNG, WebP) sang PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="i2p-files" accept="image/*" multiple class="input-file" />
        <button id="i2p-demo" class="btn btn-soft">Thêm 2 ảnh mẫu</button>
        <select id="i2p-size" class="input" style="max-width:200px">
          <option value="a4-portrait">A4 Dọc</option>
          <option value="a4-landscape">A4 Ngang</option>
          <option value="fit">Khớp kích thước ảnh</option>
        </select>
        <input type="number" id="i2p-margin" class="input" value="20" min="0" max="80" style="max-width:95px" title="Lề (pt)" />
        <button id="i2p-run" class="btn btn-primary" disabled>Tạo & Tải PDF</button>
      </div>
      <p id="i2p-status" class="status-text">Chọn 1 hoặc nhiều ảnh để gộp thành PDF.</p>
      <div id="i2p-grid" class="thumb-grid"></div>
    </div>
  `;
  const imgs = []; // { name, dataUrl, w, h }
  const grid = container.querySelector('#i2p-grid');
  const runBtn = container.querySelector('#i2p-run');
  const statusEl = container.querySelector('#i2p-status');

  function redraw() {
    grid.innerHTML = '';
    imgs.forEach((im, idx) => {
      const card = document.createElement('div');
      card.className = 'thumb-card';
      card.innerHTML = `<img src="${im.dataUrl}" alt="${im.name}" /><span>${idx + 1}. ${im.name}</span>`;
      const del = document.createElement('button');
      del.className = 'btn btn-danger btn-xs';
      del.textContent = 'Xóa';
      del.onclick = () => { imgs.splice(idx, 1); redraw(); };
      card.appendChild(del);
      grid.appendChild(card);
    });
    runBtn.disabled = imgs.length === 0;
    statusEl.textContent = imgs.length ? `Đã chọn ${imgs.length} ảnh.` : 'Chọn 1 hoặc nhiều ảnh để gộp thành PDF.';
  }

  function addImageFile(name, dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        // Normalize to JPEG dataURL via canvas so WebP/PNG/JPG all embed cleanly
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        imgs.push({ name, dataUrl: c.toDataURL('image/jpeg', 0.92), w: img.width, h: img.height });
        resolve();
      };
      img.src = dataUrl;
    });
  }

  container.querySelector('#i2p-files').addEventListener('change', async (e) => {
    for (const f of e.target.files || []) {
      const url = URL.createObjectURL(f);
      await addImageFile(f.name, url);
      URL.revokeObjectURL(url);
    }
    redraw();
  });

  container.querySelector('#i2p-demo').addEventListener('click', async () => {
    for (let k = 1; k <= 2; k++) {
      const c = document.createElement('canvas');
      c.width = 600; c.height = 800;
      const ctx = c.getContext('2d');
      ctx.fillStyle = k === 1 ? '#eff6ff' : '#ecfdf5';
      ctx.fillRect(0, 0, 600, 800);
      ctx.fillStyle = '#1e3a8a';
      ctx.font = 'bold 40px Arial';
      ctx.fillText(`Ảnh mẫu số ${k}`, 150, 400);
      await addImageFile(`Anh_mau_${k}.jpg`, c.toDataURL('image/jpeg', 0.9));
    }
    redraw();
  });

  runBtn.addEventListener('click', async () => {
    const { PDFDocument } = getPDFLib();
    const doc = await PDFDocument.create();
    const sizeMode = container.querySelector('#i2p-size').value;
    const margin = Number(container.querySelector('#i2p-margin').value || 0);

    for (const im of imgs) {
      const bytes = Uint8Array.from(atob(im.dataUrl.split(',')[1]), (ch) => ch.charCodeAt(0));
      const jpg = await doc.embedJpg(bytes);
      let pw = im.w, ph = im.h;
      if (sizeMode === 'a4-portrait') { pw = 595.28; ph = 841.89; }
      else if (sizeMode === 'a4-landscape') { pw = 841.89; ph = 595.28; }
      const page = doc.addPage([pw, ph]);
      const availW = Math.max(10, pw - margin * 2);
      const availH = Math.max(10, ph - margin * 2);
      const scale = Math.min(availW / im.w, availH / im.h);
      const dw = im.w * scale;
      const dh = im.h * scale;
      page.drawImage(jpg, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    }
    downloadBytes(await doc.save(), 'Images_To_PDF.pdf');
    statusEl.textContent = `Đã tạo PDF gồm ${imgs.length} trang!`;
  });
}

// ---------------------------------------------------------------------------
// 12. PDF SANG ẢNH (PDF TO IMAGES)
// ---------------------------------------------------------------------------
function renderPdfToImages(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Chuyển PDF sang Ảnh (PNG / JPG)</h3>
      <div class="toolbar-row">
        <input type="file" id="p2i-file" accept="application/pdf" class="input-file" />
        <button id="p2i-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <select id="p2i-fmt" class="input" style="max-width:120px">
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
        </select>
        <select id="p2i-dpi" class="input" style="max-width:140px">
          <option value="1.0">72 DPI (Nhanh)</option>
          <option value="2.0" selected>150 DPI (Chuẩn)</option>
          <option value="3.0">220 DPI (Nét cao)</option>
        </select>
        <button id="p2i-run" class="btn btn-primary" disabled>Xuất Ảnh & Tải ZIP</button>
      </div>
      <p id="p2i-status" class="status-text">Chưa nạp PDF.</p>
      <div id="p2i-grid" class="thumb-grid"></div>
    </div>
  `;
  let pdfBytes = null;
  const runBtn = container.querySelector('#p2i-run');
  const statusEl = container.querySelector('#p2i-status');
  const grid = container.querySelector('#p2i-grid');

  async function load(bytes, name) {
    pdfBytes = bytes;
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}". Chọn định dạng & DPI rồi bấm Xuất Ảnh.`;
  }

  container.querySelector('#p2i-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#p2i-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('PDF sang Ảnh'), 'Mau_pdf_anh.pdf');
  });

  runBtn.addEventListener('click', async () => {
    const fmt = container.querySelector('#p2i-fmt').value;
    const scale = Number(container.querySelector('#p2i-dpi').value);
    const jsDoc = await loadPdfJsDoc(pdfBytes);
    const zip = new window.JSZip();
    grid.innerHTML = '';

    for (let p = 1; p <= jsDoc.numPages; p++) {
      statusEl.textContent = `Đang xuất ảnh trang ${p}/${jsDoc.numPages}...`;
      const { canvas } = await renderPageToCanvas(jsDoc, p, scale);
      const mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
      const dataUrl = canvas.toDataURL(mime, 0.92);
      const b64 = dataUrl.split(',')[1];
      const ext = fmt === 'png' ? 'png' : 'jpg';
      zip.file(`Trang_${p}.${ext}`, b64, { base64: true });

      const card = document.createElement('div');
      card.className = 'thumb-card';
      card.innerHTML = `<img src="${dataUrl}" alt="Trang ${p}" /><span>Trang ${p}</span>`;
      const dl = document.createElement('button');
      dl.className = 'btn btn-soft btn-xs';
      dl.textContent = `Tải .${ext}`;
      dl.onclick = () => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        downloadBytes(bytes, `Trang_${p}.${ext}`, mime);
      };
      card.appendChild(dl);
      grid.appendChild(card);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBytes(zipBlob, 'PDF_Images.zip', 'application/zip');
    statusEl.textContent = `Đã xuất xong ${jsDoc.numPages} trang ảnh và tải gói ZIP!`;
  });
}

// ---------------------------------------------------------------------------
// 13. PDF SANG WORD (.DOCX)
// ---------------------------------------------------------------------------
function renderPdfToWord(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Chuyển PDF sang Word (.docx)</h3>
      <div class="toolbar-row">
        <input type="file" id="p2w-file" accept="application/pdf" class="input-file" />
        <button id="p2w-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <button id="p2w-ai-clean" class="btn btn-soft" disabled>Dùng AI chuẩn hóa văn bản</button>
        <button id="p2w-run" class="btn btn-primary" disabled>Chuyển &amp; Tải .DOCX</button>
      </div>
      <p id="p2w-status" class="status-text">Trích xuất văn bản theo từng trang PDF thành file Word .docx mở trực tiếp.</p>
      <textarea id="p2w-preview" class="input" rows="14" placeholder="Nội dung văn bản trích xuất sẽ hiển thị ở đây..."></textarea>
    </div>
  `;
  let pdfBytes = null;
  let extracted = [];
  let baseName = 'Document';
  const runBtn = container.querySelector('#p2w-run');
  const aiBtn = container.querySelector('#p2w-ai-clean');
  const statusEl = container.querySelector('#p2w-status');
  const preview = container.querySelector('#p2w-preview');

  async function load(bytes, name) {
    pdfBytes = bytes;
    baseName = name.replace(/\.pdf$/i, '');
    statusEl.textContent = 'Đang đọc và phân tích cấu trúc văn bản PDF...';
    const jsDoc = await loadPdfJsDoc(bytes);
    extracted = await extractStructuredPages(jsDoc);
    preview.value = extracted
      .map((pg) => `=== TRANG ${pg.pageNum} ===\n${pg.lines.join('\n')}`)
      .join('\n\n');
    runBtn.disabled = false;
    aiBtn.disabled = false;
    statusEl.textContent = `Đã trích xuất ${extracted.length} trang. Bấm "Chuyển & Tải .DOCX" để lưu file Word.`;
  }

  aiBtn.addEventListener('click', async () => {
    if (!preview.value.trim()) return;
    aiBtn.disabled = true;
    statusEl.textContent = 'Đang dùng AI chuẩn hóa chính tả, ngắt đoạn và định dạng lại văn bản...';
    try {
      const cleaned = await callAI({
        systemPrompt: 'Bạn là biên tập viên soạn thảo Word. Hãy chuẩn hóa lại ngắt dòng, dấu câu và bố cục văn bản trích xuất từ PDF dưới đây cho sạch đẹp, giữ nguyên 100% nội dung gốc.',
        userPrompt: preview.value.slice(0, 26000),
      });
      preview.value = cleaned;
      extracted = [{ pageNum: 1, lines: cleaned.split('\n').filter((l) => l.trim() !== '') }];
      statusEl.textContent = 'AI đã chuẩn hóa văn bản xong! Bạn có thể bấm "Chuyển & Tải .DOCX".';
    } catch (err) {
      statusEl.textContent = `Lỗi AI: ${err.message}`;
    } finally {
      aiBtn.disabled = false;
    }
  });

  container.querySelector('#p2w-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#p2w-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu Word'), 'Tai_lieu_mau.pdf');
  });
  runBtn.addEventListener('click', async () => {
    if (!extracted.length) return;
    const blob = await buildDocxBlob(extracted, baseName);
    downloadBytes(blob, `${baseName}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    statusEl.textContent = `Đã xuất thành công file ${baseName}.docx!`;
  });
}

// ---------------------------------------------------------------------------
// 14. PDF SANG EXCEL (.XLSX / .CSV)
// ---------------------------------------------------------------------------
function renderPdfToExcel(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Chuyển PDF sang Excel (.xlsx / .csv)</h3>
      <div class="toolbar-row">
        <input type="file" id="p2x-file" accept="application/pdf" class="input-file" />
        <button id="p2x-demo" class="btn btn-soft">Dùng PDF mẫu có bảng</button>
        <button id="p2x-ai-tbl" class="btn btn-soft" disabled>Dùng AI tách bảng thông minh</button>
        <button id="p2x-xlsx" class="btn btn-primary" disabled>Tải Excel (.xlsx)</button>
        <button id="p2x-csv" class="btn btn-soft" disabled>Tải CSV (UTF-8)</button>
      </div>
      <p id="p2x-status" class="status-text">Tự động tách cột theo tọa độ X/Y từ bảng biểu trong PDF (hoặc dùng AI chuẩn hóa bảng).</p>
      <div id="p2x-table-wrap" class="table-scroll"></div>
    </div>
  `;
  let allRows = [];
  let rawLines = '';
  let baseName = 'Bang_Du_Lieu';
  const statusEl = container.querySelector('#p2x-status');
  const wrap = container.querySelector('#p2x-table-wrap');
  const btnAi = container.querySelector('#p2x-ai-tbl');
  const btnXlsx = container.querySelector('#p2x-xlsx');
  const btnCsv = container.querySelector('#p2x-csv');

  function renderTablePreview(rows) {
    const maxCols = Math.max(1, ...rows.map((r) => r.length));
    const tbl = document.createElement('table');
    tbl.className = 'data-table';
    rows.slice(0, 120).forEach((row) => {
      const tr = document.createElement('tr');
      for (let c = 0; c < maxCols; c++) {
        const td = document.createElement('td');
        td.textContent = row[c] || '';
        tr.appendChild(td);
      }
      tbl.appendChild(tr);
    });
    wrap.innerHTML = '';
    wrap.appendChild(tbl);
  }

  async function load(bytes, name) {
    baseName = name.replace(/\.pdf$/i, '');
    statusEl.textContent = 'Đang phân tích hàng và cột từ PDF...';
    const jsDoc = await loadPdfJsDoc(bytes);
    const pages = await extractStructuredPages(jsDoc);
    allRows = [];
    rawLines = pages.map((pg) => pg.lines.join('\n')).join('\n');
    for (const pg of pages) {
      allRows.push([`--- Trang ${pg.pageNum} ---`]);
      pg.tableRows.forEach((r) => allRows.push(r));
    }
    renderTablePreview(allRows);
    btnAi.disabled = false;
    btnXlsx.disabled = false;
    btnCsv.disabled = false;
    statusEl.textContent = `Đã trích xuất ${allRows.length} dòng dữ liệu từ ${pages.length} trang.`;
  }

  btnAi.addEventListener('click', async () => {
    if (!rawLines.trim()) return;
    btnAi.disabled = true;
    statusEl.textContent = 'Đang dùng AI phân tách lại thành bảng chuẩn...';
    try {
      const raw = await callAI({
        jsonMode: true,
        systemPrompt: 'Hãy trích xuất toàn bộ dữ liệu dạng bảng từ văn bản PDF và trả về JSON đúng định dạng {"rows": [["cột1", "cột2", ...], ...]}.',
        userPrompt: rawLines.slice(0, 24000),
      });
      const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
      if (Array.isArray(parsed.rows) && parsed.rows.length) {
        allRows = parsed.rows.map((r) => (Array.isArray(r) ? r.map(String) : [String(r)]));
        renderTablePreview(allRows);
        statusEl.textContent = `AI đã tách thành công ${allRows.length} dòng bảng chuẩn!`;
      } else {
        throw new Error('AI không trả về mảng rows hợp lệ.');
      }
    } catch (err) {
      statusEl.textContent = `Lỗi AI: ${err.message}`;
    } finally {
      btnAi.disabled = false;
    }
  });

  container.querySelector('#p2x-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#p2x-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Bảng số liệu PDF'), 'Bang_so_lieu.pdf');
  });
  btnXlsx.addEventListener('click', async () => {
    const blob = await buildXlsxBlob(allRows, baseName);
    downloadBytes(blob, `${baseName}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });
  btnCsv.addEventListener('click', () => {
    downloadBytes(buildCsvBlob(allRows), `${baseName}.csv`, 'text/csv;charset=utf-8;');
  });
}

// ---------------------------------------------------------------------------
// 15. CHUYỂN PDF SANG ĐEN TRẮNG (GRAYSCALE)
// ---------------------------------------------------------------------------
function renderGrayscalePdf(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Chuyển PDF sang Đen Trắng</h3>
        <input type="file" id="gs-file" accept="application/pdf" class="input-file" />
        <button id="gs-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu</button>
        <div class="field" style="margin-top:10px">
          <label>Độ tương phản: <span id="gs-c-v">115%</span></label>
          <input type="range" id="gs-c" min="80" max="170" value="115" />
        </div>
        <div class="field">
          <label>Độ phân giải xuất</label>
          <select id="gs-dpi" class="input">
            <option value="1.5">110 DPI</option>
            <option value="2.0" selected>150 DPI (In ấn tốt)</option>
            <option value="2.8">200 DPI (Sắc nét)</option>
          </select>
        </div>
        <button id="gs-run" class="btn btn-primary" style="width:100%;margin-top:10px" disabled>Chuyển Đen Trắng & Tải PDF</button>
        <p id="gs-status" class="status-text">Chưa nạp PDF.</p>
      </aside>
      <section class="panel preview-stage">
        <canvas id="gs-preview"></canvas>
      </section>
    </div>
  `;
  let pdfBytes = null;
  let jsDoc = null;
  let baseCanvas = document.createElement('canvas');
  const preview = container.querySelector('#gs-preview');
  const contrastEl = container.querySelector('#gs-c');
  const runBtn = container.querySelector('#gs-run');
  const statusEl = container.querySelector('#gs-status');

  function applyGrayscaleToCanvas(srcCanvas, dstCanvas, contrastPct) {
    dstCanvas.width = srcCanvas.width;
    dstCanvas.height = srcCanvas.height;
    const ctx = dstCanvas.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0);
    const img = ctx.getImageData(0, 0, dstCanvas.width, dstCanvas.height);
    const d = img.data;
    const factor = contrastPct / 100;
    for (let i = 0; i < d.length; i += 4) {
      let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lum = Math.max(0, Math.min(255, (lum - 128) * factor + 128));
      d[i] = d[i + 1] = d[i + 2] = lum;
    }
    ctx.putImageData(img, 0, 0);
  }

  contrastEl.addEventListener('input', () => {
    container.querySelector('#gs-c-v').textContent = `${contrastEl.value}%`;
    if (baseCanvas.width) applyGrayscaleToCanvas(baseCanvas, preview, Number(contrastEl.value));
  });

  async function load(bytes, name) {
    pdfBytes = bytes;
    jsDoc = await loadPdfJsDoc(bytes);
    await renderPageToCanvas(jsDoc, 1, 1.0, baseCanvas);
    applyGrayscaleToCanvas(baseCanvas, preview, Number(contrastEl.value));
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}" (${jsDoc.numPages} trang).`;
  }

  container.querySelector('#gs-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#gs-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu màu mẫu'), 'Mau_den_trang.pdf');
  });

  runBtn.addEventListener('click', async () => {
    const { PDFDocument } = getPDFLib();
    const outDoc = await PDFDocument.create();
    const scale = Number(container.querySelector('#gs-dpi').value);
    const contrast = Number(contrastEl.value);
    for (let p = 1; p <= jsDoc.numPages; p++) {
      statusEl.textContent = `Đang chuyển đen trắng trang ${p}/${jsDoc.numPages}...`;
      const page = await jsDoc.getPage(p);
      const origVp = page.getViewport({ scale: 1 });
      const { canvas } = await renderPageToCanvas(jsDoc, p, scale);
      applyGrayscaleToCanvas(canvas, canvas, contrast);
      const jpgUrl = canvas.toDataURL('image/jpeg', 0.9);
      const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (c) => c.charCodeAt(0));
      const img = await outDoc.embedJpg(jpgBytes);
      const pdfPage = outDoc.addPage([origVp.width, origVp.height]);
      pdfPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    downloadBytes(await outDoc.save(), 'Grayscale_SmartPDF.pdf');
    statusEl.textContent = 'Đã chuyển toàn bộ sang PDF Đen Trắng!';
  });
}

// ---------------------------------------------------------------------------
// 16. OCR PDF (NHẬN DIỆN CHỮ TỪ PDF SCAN)
// ---------------------------------------------------------------------------
function renderOcrPdf(container) {
  container.innerHTML = `
    <div class="panel tool-box">
      <h3>Nhận diện chữ từ PDF (OCR — Tesseract.js hoặc AI Vision)</h3>
      <div class="toolbar-row">
        <input type="file" id="ocr-file" accept="application/pdf" class="input-file" />
        <button id="ocr-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <select id="ocr-engine" class="input" style="max-width:210px">
          <option value="tesseract">Tesseract.js (Miễn phí cục bộ)</option>
          <option value="ai-gemini">AI Vision — Google Gemini</option>
          <option value="ai-openai">AI Vision — ChatGPT (OpenAI)</option>
        </select>
        <select id="ocr-lang" class="input" style="max-width:170px">
          <option value="vie+eng">Tiếng Việt + Anh</option>
          <option value="vie">Chỉ Tiếng Việt</option>
          <option value="eng">Chỉ Tiếng Anh</option>
        </select>
        <button id="ocr-run" class="btn btn-primary" disabled>Chạy OCR</button>
        <button id="ocr-copy" class="btn btn-soft" disabled>Copy chữ</button>
        <button id="ocr-txt" class="btn btn-soft" disabled>Tải .TXT</button>
      </div>
      <p id="ocr-status" class="status-text">Chưa nạp PDF. Có thể chọn Tesseract miễn phí hoặc AI Vision (Gemini/ChatGPT) cho chữ viết tay &amp; công thức.</p>
      <textarea id="ocr-out" class="input" rows="14" placeholder="Văn bản nhận diện được sẽ hiển thị tại đây..."></textarea>
    </div>
  `;
  let pdfBytes = null;
  const runBtn = container.querySelector('#ocr-run');
  const copyBtn = container.querySelector('#ocr-copy');
  const txtBtn = container.querySelector('#ocr-txt');
  const outEl = container.querySelector('#ocr-out');
  const statusEl = container.querySelector('#ocr-status');

  async function load(bytes, name) {
    pdfBytes = bytes;
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}". Chọn động cơ OCR rồi bấm "Chạy OCR".`;
  }

  container.querySelector('#ocr-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#ocr-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu OCR mẫu'), 'Mau_ocr.pdf');
  });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes) return;
    const engine = container.querySelector('#ocr-engine').value;
    runBtn.disabled = true;
    try {
      const jsDoc = await loadPdfJsDoc(pdfBytes);
      const chunks = [];

      if (engine.startsWith('ai-')) {
        const prov = engine.replace('ai-', '');
        for (let p = 1; p <= jsDoc.numPages; p++) {
          statusEl.textContent = `Đang dùng ${prov.toUpperCase()} Vision OCR trang ${p}/${jsDoc.numPages}...`;
          const { canvas } = await renderPageToCanvas(jsDoc, p, 1.8);
          const jpgUrl = canvas.toDataURL('image/jpeg', 0.9);
          const text = await callAI({
            providerOverride: prov,
            systemPrompt: 'Bạn là công cụ OCR chính xác cao. Hãy chép lại nguyên văn toàn bộ văn bản, bảng biểu và công thức toán học trong ảnh trang tài liệu này.',
            userPrompt: `Hãy trích xuất chính xác toàn bộ nội dung văn bản trên trang ${p}.`,
            imageBase64: jpgUrl,
          });
          chunks.push(`--- Trang ${p} ---\n${text.trim()}`);
        }
      } else {
        if (!window.Tesseract) throw new Error('Không tìm thấy Tesseract.js.');
        const lang = container.querySelector('#ocr-lang').value;
        statusEl.textContent = 'Đang khởi tạo bộ nhận diện OCR...';
        const worker = await window.Tesseract.createWorker(lang, 1, {
          logger: (m) => {
            if (m.status) {
              const pct = m.progress ? ` (${Math.round(m.progress * 100)}%)` : '';
              statusEl.textContent = `OCR: ${m.status}${pct}`;
            }
          },
        });
        for (let p = 1; p <= jsDoc.numPages; p++) {
          statusEl.textContent = `Đang OCR trang ${p}/${jsDoc.numPages}...`;
          const { canvas } = await renderPageToCanvas(jsDoc, p, 2.0);
          const res = await worker.recognize(canvas);
          chunks.push(`--- Trang ${p} ---\n${res.data.text.trim()}`);
        }
        await worker.terminate();
      }

      outEl.value = chunks.join('\n\n');
      copyBtn.disabled = false;
      txtBtn.disabled = false;
      statusEl.textContent = `Hoàn tất OCR ${jsDoc.numPages} trang!`;
    } catch (err) {
      statusEl.textContent = `Lỗi OCR: ${err.message}`;
    } finally {
      runBtn.disabled = false;
    }
  });

  copyBtn.addEventListener('click', () => {
    navigator.clipboard?.writeText(outEl.value);
    statusEl.textContent = 'Đã copy toàn bộ văn bản OCR!';
  });
  txtBtn.addEventListener('click', () => {
    downloadBytes(new Blob([outEl.value], { type: 'text/plain;charset=utf-8' }), 'OCR_KetQua.txt', 'text/plain');
  });
}
