// Làm Sáng Nền PDF (Tẩy nền xám/đen ảnh chụp & scan chuẩn máy scan chuyên dụng)
// Hỗ trợ giữ nguyên cấu trúc PDF gốc (thay thế in-place XObject JPEG khi phù hợp + fallback pdfjs-dist độ phân giải cao)

import {
  downloadBytes,
  formatBytes,
  getPDFLib,
  loadPdfJsDoc,
  readFileBytes,
  renderPageToCanvas,
} from '../utils/pdfCore.js';

/**
 * Apply 1D separable morphological max (dilate) or min (erode) pass over RGBA buffer.
 */
function separableMorph(src, mw, mh, r, isMax) {
  const tmp = new Uint8ClampedArray(src.length);
  const dst = new Uint8ClampedArray(src.length);

  for (let y = 0; y < mh; y++) {
    const rowOff = y * mw;
    for (let x = 0; x < mw; x++) {
      let vr = isMax ? 0 : 255;
      let vg = isMax ? 0 : 255;
      let vb = isMax ? 0 : 255;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(mw - 1, x + r);
      for (let kx = x0; kx <= x1; kx++) {
        const idx = (rowOff + kx) * 4;
        if (isMax) {
          if (src[idx] > vr) vr = src[idx];
          if (src[idx + 1] > vg) vg = src[idx + 1];
          if (src[idx + 2] > vb) vb = src[idx + 2];
        } else {
          if (src[idx] < vr) vr = src[idx];
          if (src[idx + 1] < vg) vg = src[idx + 1];
          if (src[idx + 2] < vb) vb = src[idx + 2];
        }
      }
      const o = (rowOff + x) * 4;
      tmp[o] = vr;
      tmp[o + 1] = vg;
      tmp[o + 2] = vb;
      tmp[o + 3] = 255;
    }
  }

  for (let y = 0; y < mh; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(mh - 1, y + r);
    for (let x = 0; x < mw; x++) {
      let vr = isMax ? 0 : 255;
      let vg = isMax ? 0 : 255;
      let vb = isMax ? 0 : 255;
      for (let ky = y0; ky <= y1; ky++) {
        const idx = (ky * mw + x) * 4;
        if (isMax) {
          if (tmp[idx] > vr) vr = tmp[idx];
          if (tmp[idx + 1] > vg) vg = tmp[idx + 1];
          if (tmp[idx + 2] > vb) vb = tmp[idx + 2];
        } else {
          if (tmp[idx] < vr) vr = tmp[idx];
          if (tmp[idx + 1] < vg) vg = tmp[idx + 1];
          if (tmp[idx + 2] < vb) vb = tmp[idx + 2];
        }
      }
      const o = (y * mw + x) * 4;
      dst[o] = vr;
      dst[o + 1] = vg;
      dst[o + 2] = vb;
      dst[o + 3] = 255;
    }
  }
  return dst;
}

/**
 * Estimate smooth local paper illumination map via Morphological Closing (Dilate -> Erode) + box smoothing.
 * Closing erases dark text/ink while keeping true local vignette/corner shadow levels without bright bleed.
 */
function buildIlluminationMap(srcCanvas, radiusPx = 36) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ds = Math.max(4, Math.min(10, Math.round(Math.max(w, h) / 200)));
  const mw = Math.max(24, Math.ceil(w / ds));
  const mh = Math.max(24, Math.ceil(h / ds));

  const small = document.createElement('canvas');
  small.width = mw;
  small.height = mh;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(srcCanvas, 0, 0, mw, mh);
  const img = sctx.getImageData(0, 0, mw, mh);

  const r = Math.max(2, Math.min(10, Math.round(radiusPx / ds)));
  const dilated = separableMorph(img.data, mw, mh, r, true);
  const closed = separableMorph(dilated, mw, mh, r, false);

  // Smooth 3x3 box pass to avoid any block edges
  const smooth = img.data;
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      let sr = 0, sg = 0, sb = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= mh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= mw) continue;
          const idx = (ny * mw + nx) * 4;
          sr += closed[idx];
          sg += closed[idx + 1];
          sb += closed[idx + 2];
          cnt++;
        }
      }
      const o = (y * mw + x) * 4;
      smooth[o] = sr / cnt;
      smooth[o + 1] = sg / cnt;
      smooth[o + 2] = sb / cnt;
      smooth[o + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = w;
  bgCanvas.height = h;
  const bctx = bgCanvas.getContext('2d', { willReadFrequently: true });
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(small, 0, 0, w, h);
  return bctx.getImageData(0, 0, w, h).data;
}

/**
 * Clean gray/dark/shadowed paper background on a canvas while preserving crisp ink & colors.
 * Exported for automated verification in tests/e2e_test.html.
 */
export function cleanScanCanvas(srcCanvas, dstCanvas, {
  mode = 'color',        // 'color' | 'grayscale' | 'bw'
  whitePoint = 222,      // 180..248: higher = more aggressive white background cleanup
  inkGamma = 1.25,       // 0.8..2.2: higher = darker, crisper text
  shadowRadius = 36,     // 16..64: local illumination kernel radius
  despeckle = false,
} = {}) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCanvas.width = w;
  dstCanvas.height = h;

  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const srcImg = sctx.getImageData(0, 0, w, h);
  const src = srcImg.data;
  const bg = buildIlluminationMap(srcCanvas, shadowRadius);

  const dctx = dstCanvas.getContext('2d', { willReadFrequently: true });
  const outImg = dctx.createImageData(w, h);
  const out = outImg.data;

  const wp = Math.max(150, Math.min(250, Number(whitePoint)));
  const rampLow = wp - 18;

  for (let i = 0; i < src.length; i += 4) {
    const bgR = Math.max(28, bg[i]);
    const bgG = Math.max(28, bg[i + 1]);
    const bgB = Math.max(28, bg[i + 2]);

    // Local illumination normalization (dividing by local background)
    let nr = Math.min(255, (src[i] * 255) / bgR);
    let ng = Math.min(255, (src[i + 1] * 255) / bgG);
    let nb = Math.min(255, (src[i + 2] * 255) / bgB);

    const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

    if (mode === 'bw') {
      if (lum >= wp - 12) {
        out[i] = out[i + 1] = out[i + 2] = 255;
      } else {
        const t = Math.max(0, Math.min(1, lum / (wp - 12)));
        const v = Math.round(Math.pow(t, inkGamma * 1.35) * 255);
        out[i] = out[i + 1] = out[i + 2] = v < 110 ? Math.max(0, Math.round(v * 0.7)) : v;
      }
      out[i + 3] = 255;
      continue;
    }

    // Soft white-clip ramp so paper snaps to 255 while anti-aliased text stays smooth
    if (lum >= wp) {
      out[i] = out[i + 1] = out[i + 2] = 255;
      out[i + 3] = 255;
      continue;
    }

    // Ink crispness gamma curve
    const scaleLum = Math.max(0, Math.min(1, lum / wp));
    const adjLum = Math.pow(scaleLum, inkGamma) * 255;
    const ratio = lum > 1 ? adjLum / lum : 1;

    nr = Math.max(0, Math.min(255, nr * ratio));
    ng = Math.max(0, Math.min(255, ng * ratio));
    nb = Math.max(0, Math.min(255, nb * ratio));

    // Blend smoothly into pure white inside [rampLow, wp]
    if (lum > rampLow) {
      const alpha = (lum - rampLow) / (wp - rampLow);
      nr = nr + (255 - nr) * alpha;
      ng = ng + (255 - ng) * alpha;
      nb = nb + (255 - nb) * alpha;
    }

    if (mode === 'grayscale') {
      const g = Math.round(0.299 * nr + 0.587 * ng + 0.114 * nb);
      out[i] = out[i + 1] = out[i + 2] = g;
    } else {
      out[i] = Math.round(nr);
      out[i + 1] = Math.round(ng);
      out[i + 2] = Math.round(nb);
    }
    out[i + 3] = 255;
  }

  // Optional light despeckle: remove isolated single dark pixels surrounded by pure white
  if (despeckle && w > 2 && h > 2) {
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const l = 0.299 * copy[idx] + 0.587 * copy[idx + 1] + 0.114 * copy[idx + 2];
        if (l < 235) {
          let whiteNeighbors = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const ni = ((y + dy) * w + (x + dx)) * 4;
              if (copy[ni] > 246 && copy[ni + 1] > 246 && copy[ni + 2] > 246) whiteNeighbors++;
            }
          }
          if (whiteNeighbors >= 7) {
            out[idx] = out[idx + 1] = out[idx + 2] = 255;
          }
        }
      }
    }
  }

  dctx.putImageData(outImg, 0, 0);
}

/**
 * Create a realistic dark/gray uneven-shadow photographed PDF (2 pages) for instant testing!
 */
export async function createDarkScannedDemoPdfBytes() {
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const pages = [
    {
      title: 'CONG HOA XA HOI CHU NGHIA VIET NAM',
      sub: 'Ban scan / chup dien thoai bi toi goc & nen xam',
      lines: [
        'Kinh gui: Phong hanh chinh tong hop',
        'Noi dung: Tai lieu mau co nen xam do chup anh thieu sang.',
        'Muc tieu: Tay nen xam den thanh nen trang tinh nhu may scan.',
        'Giu nguyen chu den, dau moc do va cau truc trang goc.',
      ],
    },
    {
      title: 'BANG TONG HOP SO LIEU SCAN (TRANG 2)',
      sub: 'Kiem tra giu nguyen dinh dang bang & chu mau',
      lines: [
        'STT   Muc chi tieu        So luong   Ghi chu',
        '01    Ho so luu tru       120        Da kiem tra',
        '02    Tai lieu in an      45         Hoan thanh',
      ],
    },
  ];

  for (let p = 0; p < pages.length; p++) {
    if (p > 0) doc.addPage();
    const pg = pages[p];
    const c = document.createElement('canvas');
    c.width = 1190;
    c.height = 1684;
    const ctx = c.getContext('2d');

    // Uneven dark-gray photographed paper gradient (dark ~105 in corners, ~175 in center)
    const grad = ctx.createRadialGradient(595, 760, 120, 595, 842, 1050);
    grad.addColorStop(0, '#b2b6bc');
    grad.addColorStop(0.65, '#8c9199');
    grad.addColorStop(1, '#5d626b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle scanner noise
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    for (let k = 0; k < 450; k++) {
      ctx.fillRect((k * 173) % c.width, (k * 317) % c.height, 3, 3);
    }

    // Crisp ink content on top of gray background
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 38px Arial, sans-serif';
    ctx.fillText(pg.title, 90, 150);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'italic 26px Arial, sans-serif';
    ctx.fillText(pg.sub, 90, 210);

    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 3;
    ctx.strokeRect(80, 250, 1030, 360);

    ctx.fillStyle = '#0f172a';
    ctx.font = '28px Arial, sans-serif';
    pg.lines.forEach((ln, idx) => {
      ctx.fillText(ln, 110, 320 + idx * 65);
    });

    // Red stamp
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(930, 740, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('DA DUYET', 865, 748);

    const jpgUrl = c.toDataURL('image/jpeg', 0.9);
    doc.addImage(jpgUrl, 'JPEG', 0, 0, 595.28, 841.89);

    // Invisible selectable OCR text layer (PDF render mode 3) to test structure preservation
    doc.setFontSize(10);
    doc.text(pg.title, 40, 40, { renderingMode: 'invisible' });
    pg.lines.forEach((ln, idx) => doc.text(ln, 40, 100 + idx * 16, { renderingMode: 'invisible' }));
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Brighten an entire PDF while preserving original page dimensions, metadata,
 * and (when pages use standard JPEG XObjects) replacing image streams in-place
 * so vector text/OCR layers, links, and PDF structure remain 100% intact.
 */
export async function processBrightenPdfBytes(pdfBytes, opts, onProgress = null) {
  const { PDFDocument, PDFName, PDFRawStream } = getPDFLib();
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  const jsDoc = await loadPdfJsDoc(pdfBytes);
  const scale = Number(opts.scale || 2.5); // ~180-220 DPI default

  let inPlaceCount = 0;
  let renderedCount = 0;

  for (let p = 0; p < pages.length; p++) {
    if (onProgress) onProgress(p + 1, pages.length);
    const page = pages[p];
    let replacedInPlace = false;

    // Path 1: Try in-place replacement of full-page JPEG XObject(s) to preserve 100% of OCR text & vectors!
    if (opts.preserveStructure !== false) {
      try {
        const resources = page.node.Resources();
        const xObjDict = resources?.lookup(PDFName.of('XObject'));
        if (xObjDict && typeof xObjDict.entries === 'function') {
          const entries = Array.from(xObjDict.entries());
          const jpegEntries = entries.filter(([, ref]) => {
            const obj = pdfDoc.context.lookup(ref);
            if (!(obj instanceof PDFRawStream)) return false;
            const subtype = obj.dict.get(PDFName.of('Subtype'));
            const filter = obj.dict.get(PDFName.of('Filter'));
            const smask = obj.dict.get(PDFName.of('SMask'));
            const cs = obj.dict.get(PDFName.of('ColorSpace'));
            const w = obj.dict.get(PDFName.of('Width'))?.asNumber?.() || 0;
            const h = obj.dict.get(PDFName.of('Height'))?.asNumber?.() || 0;
            const isJpg = filter && filter.toString() === '/DCTDecode';
            const isRgbOrGray = !cs || cs.toString() === '/DeviceRGB' || cs.toString() === '/DeviceGray';
            return subtype?.toString() === '/Image' && isJpg && !smask && isRgbOrGray && w >= 250 && h >= 250;
          });

          if (jpegEntries.length >= 1 && jpegEntries.length === entries.length) {
            for (const [, ref] of jpegEntries) {
              const stream = pdfDoc.context.lookup(ref);
              const blob = new Blob([stream.contents], { type: 'image/jpeg' });
              const bmp = await createImageBitmap(blob);
              const srcC = document.createElement('canvas');
              srcC.width = bmp.width;
              srcC.height = bmp.height;
              srcC.getContext('2d').drawImage(bmp, 0, 0);
              bmp.close?.();

              const dstC = document.createElement('canvas');
              cleanScanCanvas(srcC, dstC, opts);
              const jpgUrl = dstC.toDataURL('image/jpeg', 0.92);
              const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (ch) => ch.charCodeAt(0));

              stream.contents = jpgBytes;
              stream.dict.set(PDFName.of('Length'), pdfDoc.context.obj(jpgBytes.length));
              stream.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
              stream.dict.set(PDFName.of('BitsPerComponent'), pdfDoc.context.obj(8));
            }
            replacedInPlace = true;
            inPlaceCount++;
          }
        }
      } catch {
        replacedInPlace = false;
      }
    }

    // Path 2: High-DPI full-page fallback for non-JPEG / CMYK / vector-shaded / multi-layer scans
    if (!replacedInPlace) {
      const jsPage = await jsDoc.getPage(p + 1);
      const origVp = jsPage.getViewport({ scale: 1 });
      const { canvas: srcC } = await renderPageToCanvas(jsDoc, p + 1, scale);
      const dstC = document.createElement('canvas');
      cleanScanCanvas(srcC, dstC, opts);

      const jpgUrl = dstC.toDataURL('image/jpeg', 0.92);
      const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (ch) => ch.charCodeAt(0));
      const emb = await pdfDoc.embedJpg(jpgBytes);

      // Replace page contents cleanly while keeping original page size & PDF metadata/outlines
      const rot = page.getRotation().angle || 0;
      page.node.delete(PDFName.of('Contents'));
      page.node.delete(PDFName.of('CropBox'));
      if (rot) page.node.delete(PDFName.of('Rotate'));
      page.setSize(origVp.width, origVp.height);
      page.drawImage(emb, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      renderedCount++;
    }
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return { bytes: outBytes, pageCount: pages.length, inPlaceCount, renderedCount };
}

export function renderBrightenTool(container) {
  container.innerHTML = `
    <div class="tool-grid-2">
      <aside class="panel control-panel">
        <h3>Làm Sáng Nền PDF (Scan / Ảnh Chụp)</h3>
        <input type="file" id="br-file" accept="application/pdf" class="input-file" />
        <button id="br-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF nền xám/tối mẫu (2 trang)</button>

        <div class="field" style="margin-top:10px">
          <label>Chế độ làm sáng chuẩn máy scan</label>
          <select id="br-mode" class="input">
            <option value="color">Giữ màu gốc + Tẩy nền trắng tinh (Khuyên dùng)</option>
            <option value="bw">Đen trắng sắc nét (Chuẩn in văn bản)</option>
            <option value="grayscale">Thang xám sạch nền</option>
          </select>
        </div>

        <div class="field">
          <label>Độ tẩy nền xám / bóng tối: <span id="br-wp-v">222</span></label>
          <input type="range" id="br-wp" min="175" max="246" value="222" />
        </div>

        <div class="field">
          <label>Độ đậm nét chữ: <span id="br-gam-v">1.25</span></label>
          <input type="range" id="br-gam" min="80" max="220" value="125" />
        </div>

        <div class="field">
          <label>Khử bóng loang không đều: <span id="br-rad-v">36</span>px</label>
          <input type="range" id="br-rad" min="16" max="64" value="36" />
        </div>

        <div class="field">
          <label>Độ phân giải xuất (khi kết xuất lại)</label>
          <select id="br-dpi" class="input">
            <option value="2.08">150 DPI (Nhanh)</option>
            <option value="3.05" selected>220 DPI (Chuẩn máy scan)</option>
            <option value="4.16">300 DPI (Siêu nét để in)</option>
          </select>
        </div>

        <div class="checks">
          <label class="check"><input type="checkbox" id="br-preserve" checked /> Giữ nguyên cấu trúc &amp; lớp chữ gốc (khi có thể)</label>
          <label class="check"><input type="checkbox" id="br-despeckle" checked /> Khử nhiễu hạt giấy scan nhẹ</label>
          <label class="check"><input type="checkbox" id="br-compare" checked /> Hiển thị so sánh Trước | Sau</label>
        </div>

        <div class="toolbar-row">
          <button id="br-prev" class="btn btn-soft btn-sm" disabled>◀ Trang</button>
          <span id="br-page-lbl">0/0</span>
          <button id="br-next" class="btn btn-soft btn-sm" disabled>Trang ▶</button>
        </div>

        <button id="br-run" class="btn btn-primary" style="width:100%;margin-top:10px" disabled>Làm Sáng Nền &amp; Tải PDF</button>
        <p id="br-status" class="status-text">Chưa nạp PDF. Chọn file PDF bị xám/đen nền hoặc bấm nút PDF mẫu.</p>
      </aside>

      <section class="panel preview-stage" style="flex-direction:column;gap:12px;align-items:stretch">
        <div id="br-preview-grid" class="compare-grid">
          <div class="compare-pane" id="br-before-pane">
            <div class="compare-label">TRƯỚC (Bản gốc)</div>
            <canvas id="br-before"></canvas>
          </div>
          <div class="compare-pane">
            <div class="compare-label" style="color:#15803d">SAU (Đã làm sáng nền chuẩn scan)</div>
            <canvas id="br-after"></canvas>
          </div>
        </div>
      </section>
    </div>
  `;

  let pdfBytes = null;
  let origName = 'Document.pdf';
  let jsDoc = null;
  let curPage = 1;

  const beforeCanvas = container.querySelector('#br-before');
  const afterCanvas = container.querySelector('#br-after');
  const beforePane = container.querySelector('#br-before-pane');
  const modeEl = container.querySelector('#br-mode');
  const wpEl = container.querySelector('#br-wp');
  const gamEl = container.querySelector('#br-gam');
  const radEl = container.querySelector('#br-rad');
  const dpiEl = container.querySelector('#br-dpi');
  const preserveEl = container.querySelector('#br-preserve');
  const despeckleEl = container.querySelector('#br-despeckle');
  const compareEl = container.querySelector('#br-compare');
  const runBtn = container.querySelector('#br-run');
  const prevBtn = container.querySelector('#br-prev');
  const nextBtn = container.querySelector('#br-next');
  const pageLbl = container.querySelector('#br-page-lbl');
  const statusEl = container.querySelector('#br-status');

  function currentOpts() {
    return {
      mode: modeEl.value,
      whitePoint: Number(wpEl.value),
      inkGamma: Number(gamEl.value) / 100,
      shadowRadius: Number(radEl.value),
      despeckle: despeckleEl.checked,
      preserveStructure: preserveEl.checked,
      scale: Number(dpiEl.value),
    };
  }

  function refreshPreview() {
    container.querySelector('#br-wp-v').textContent = wpEl.value;
    container.querySelector('#br-gam-v').textContent = (Number(gamEl.value) / 100).toFixed(2);
    container.querySelector('#br-rad-v').textContent = radEl.value;
    beforePane.style.display = compareEl.checked ? 'flex' : 'none';
    if (!beforeCanvas.width) return;
    cleanScanCanvas(beforeCanvas, afterCanvas, currentOpts());
  }

  [modeEl, wpEl, gamEl, radEl, despeckleEl, compareEl].forEach((el) => el.addEventListener('input', refreshPreview));

  async function renderCurPage() {
    if (!jsDoc) return;
    await renderPageToCanvas(jsDoc, curPage, 1.15, beforeCanvas);
    pageLbl.textContent = `${curPage}/${jsDoc.numPages}`;
    refreshPreview();
  }

  async function load(bytes, name) {
    pdfBytes = bytes;
    origName = name;
    jsDoc = await loadPdfJsDoc(bytes);
    curPage = 1;
    [runBtn, prevBtn, nextBtn].forEach((b) => (b.disabled = false));
    await renderCurPage();
    statusEl.textContent = `Đã nạp "${name}" (${jsDoc.numPages} trang • ${formatBytes(bytes.length)}). Chỉnh thông số nếu cần rồi bấm Làm Sáng Nền.`;
  }

  container.querySelector('#br-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });

  container.querySelector('#br-demo').addEventListener('click', async () => {
    await load(await createDarkScannedDemoPdfBytes(), 'Ban_scan_nen_xam_mau.pdf');
  });

  prevBtn.addEventListener('click', () => {
    if (curPage > 1) {
      curPage--;
      renderCurPage();
    }
  });
  nextBtn.addEventListener('click', () => {
    if (jsDoc && curPage < jsDoc.numPages) {
      curPage++;
      renderCurPage();
    }
  });

  runBtn.addEventListener('click', async () => {
    if (!pdfBytes) return;
    runBtn.disabled = true;
    try {
      const res = await processBrightenPdfBytes(pdfBytes, currentOpts(), (cur, tot) => {
        statusEl.textContent = `Đang làm sáng nền trang ${cur}/${tot}...`;
      });
      downloadBytes(res.bytes, `Brightened_${origName}`);
      statusEl.textContent = `Hoàn tất ${res.pageCount} trang (${formatBytes(res.bytes.length)})! Giữ nguyên cấu trúc in-place: ${res.inPlaceCount} trang, kết xuất chuẩn scan: ${res.renderedCount} trang.`;
    } catch (err) {
      statusEl.textContent = `Lỗi xử lý: ${err.message}`;
    } finally {
      runBtn.disabled = false;
    }
  });
}
