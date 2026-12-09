// Security PDF Tools: Protect (Encrypt with password & permissions) & Unlock (Decrypt with valid password)

import {
  createDemoPdfBytes,
  downloadBytes,
  getPDFLib,
  loadPdfJsDoc,
  readFileBytes,
  renderPageToCanvas,
} from '../utils/pdfCore.js';

export function renderSecurityTool(toolId, container) {
  if (toolId === 'protect-pdf') return renderProtectTool(container);
  if (toolId === 'unlock-pdf') return renderUnlockTool(container);
  return null;
}

// ---------------------------------------------------------------------------
// 17. ĐẶT MẬT KHẨU BẢO VỆ PDF (PROTECT PDF)
// ---------------------------------------------------------------------------
function renderProtectTool(container) {
  container.innerHTML = `
    <div class="panel tool-box" style="max-width:720px;margin:0 auto">
      <h3>Đặt Mật Khẩu Bảo Vệ PDF</h3>
      <div class="toolbar-row">
        <input type="file" id="pr-file" accept="application/pdf" class="input-file" />
        <button id="pr-demo" class="btn btn-soft">Dùng PDF mẫu</button>
      </div>
      <div class="row-2" style="margin-top:12px">
        <div class="field">
          <label>Mật khẩu mở file (User Password)</label>
          <input type="password" id="pr-user-pw" class="input" placeholder="Nhập mật khẩu mở PDF..." />
        </div>
        <div class="field">
          <label>Mật khẩu chủ sở hữu (tùy chọn)</label>
          <input type="password" id="pr-owner-pw" class="input" placeholder="Để trống nếu dùng chung..." />
        </div>
      </div>
      <div class="checks" style="margin:10px 0">
        <label class="check"><input type="checkbox" id="pr-perm-print" checked /> Cho phép in tài liệu</label>
        <label class="check"><input type="checkbox" id="pr-perm-copy" /> Cho phép sao chép văn bản</label>
        <label class="check"><input type="checkbox" id="pr-perm-mod" /> Cho phép chỉnh sửa</label>
      </div>
      <button id="pr-run" class="btn btn-primary" disabled>Mã Hóa & Tải PDF Có Mật Khẩu</button>
      <p id="pr-status" class="status-text">Chưa nạp PDF.</p>
    </div>
  `;
  let pdfBytes = null;
  let origName = 'Protected.pdf';
  const runBtn = container.querySelector('#pr-run');
  const statusEl = container.querySelector('#pr-status');

  function setFile(bytes, name) {
    pdfBytes = bytes;
    origName = name;
    runBtn.disabled = false;
    statusEl.textContent = `Đã nạp "${name}". Nhập mật khẩu rồi bấm Mã Hóa.`;
  }

  container.querySelector('#pr-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) setFile(await readFileBytes(f), f.name);
  });
  container.querySelector('#pr-demo').addEventListener('click', async () => {
    setFile(await createDemoPdfBytes('Tài liệu bảo mật'), 'Mau_bao_mat.pdf');
  });

  runBtn.addEventListener('click', async () => {
    const userPw = container.querySelector('#pr-user-pw').value;
    const ownerPw = container.querySelector('#pr-owner-pw').value || userPw;
    if (!userPw) {
      statusEl.textContent = 'Vui lòng nhập mật khẩu mở file.';
      return;
    }
    try {
      const perms = [];
      if (container.querySelector('#pr-perm-print').checked) perms.push('print');
      if (container.querySelector('#pr-perm-copy').checked) perms.push('copy');
      if (container.querySelector('#pr-perm-mod').checked) perms.push('modify');

      const jsDoc = await loadPdfJsDoc(pdfBytes);
      const firstPage = await jsDoc.getPage(1);
      const firstVp = firstPage.getViewport({ scale: 1 });
      const encrypted = new window.jspdf.jsPDF({
        unit: 'pt',
        format: [firstVp.width, firstVp.height],
        orientation: firstVp.width > firstVp.height ? 'l' : 'p',
        encryption: {
          userPassword: userPw,
          ownerPassword: ownerPw,
          userPermissions: perms,
        },
      });

      for (let p = 1; p <= jsDoc.numPages; p++) {
        statusEl.textContent = `Đang mã hóa trang ${p}/${jsDoc.numPages}...`;
        const page = await jsDoc.getPage(p);
        const vp = page.getViewport({ scale: 1 });
        if (p > 1) encrypted.addPage([vp.width, vp.height], vp.width > vp.height ? 'l' : 'p');
        const { canvas } = await renderPageToCanvas(jsDoc, p, 2.0);
        const imgUrl = canvas.toDataURL('image/jpeg', 0.92);
        encrypted.addImage(imgUrl, 'JPEG', 0, 0, vp.width, vp.height);
      }
      const outBytes = new Uint8Array(encrypted.output('arraybuffer'));
      downloadBytes(outBytes, `Protected_${origName}`);
      statusEl.textContent = `Đã mã hóa thành công "${origName}" với mật khẩu!`;
    } catch (err) {
      statusEl.textContent = `Lỗi mã hóa: ${err.message}`;
    }
  });
}

// ---------------------------------------------------------------------------
// 18. MỞ KHÓA PDF (UNLOCK PDF — YÊU CẦU MẬT KHẨU HỢP LỆ)
// ---------------------------------------------------------------------------
function renderUnlockTool(container) {
  container.innerHTML = `
    <div class="panel tool-box" style="max-width:680px;margin:0 auto">
      <h3>Mở Khóa File PDF Đã Đặt Mật Khẩu</h3>
      <p class="muted" style="font-size:13px">Nhập đúng mật khẩu hiện tại của tài liệu để xuất ra bản PDF không cần mật khẩu.</p>
      <div class="toolbar-row" style="margin-top:10px">
        <input type="file" id="ul-file" accept="application/pdf" class="input-file" />
      </div>
      <div class="field" style="margin-top:12px">
        <label>Mật khẩu hiện tại của PDF</label>
        <input type="password" id="ul-pw" class="input" placeholder="Nhập mật khẩu để giải mã..." />
      </div>
      <button id="ul-run" class="btn btn-primary" disabled>Mở Khóa & Tải PDF</button>
      <p id="ul-status" class="status-text">Chọn file PDF có mật khẩu.</p>
    </div>
  `;
  let pdfBytes = null;
  let origName = 'Unlocked.pdf';
  const runBtn = container.querySelector('#ul-run');
  const statusEl = container.querySelector('#ul-status');

  container.querySelector('#ul-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) {
      pdfBytes = await readFileBytes(f);
      origName = f.name;
      runBtn.disabled = false;
      statusEl.textContent = `Đã chọn "${f.name}". Nhập mật khẩu và bấm Mở Khóa.`;
    }
  });

  runBtn.addEventListener('click', async () => {
    const pw = container.querySelector('#ul-pw').value;
    try {
      statusEl.textContent = 'Đang giải mã PDF...';
      const jsDoc = await loadPdfJsDoc(pdfBytes, pw);
      const { PDFDocument } = getPDFLib();
      const outDoc = await PDFDocument.create();
      for (let p = 1; p <= jsDoc.numPages; p++) {
        statusEl.textContent = `Đang xuất trang ${p}/${jsDoc.numPages}...`;
        const page = await jsDoc.getPage(p);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await renderPageToCanvas(jsDoc, p, 2.0);
        const jpgUrl = canvas.toDataURL('image/jpeg', 0.94);
        const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (c) => c.charCodeAt(0));
        const img = await outDoc.embedJpg(jpgBytes);
        const pdfPage = outDoc.addPage([vp.width, vp.height]);
        pdfPage.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      }
      downloadBytes(await outDoc.save(), `Unlocked_${origName}`);
      statusEl.textContent = 'Đã gỡ mật khẩu và tải PDF mở khóa!';
    } catch (err) {
      statusEl.textContent = `Không thể mở khóa (sai mật khẩu hoặc file lỗi): ${err.message}`;
    }
  });
}
