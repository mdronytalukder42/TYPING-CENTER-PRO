import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { CenterSettings, Invoice, InvoiceItem, Language } from '../types/database';

export function formatQAR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `QAR ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDateTime(iso: string, lang: Language = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-QA' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateOnly(iso: string, lang: Language = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-QA' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function isSameDay(isoA: string, isoB: string): boolean {
  return isoA.slice(0, 10) === isoB.slice(0, 10);
}

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export async function parseExcelOrCsvFile(file: File): Promise<Record<string, string>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  return rawRows.map((row) => {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      const cleanKey = k.trim().toLowerCase().replace(/[\s_-]+/g, '');
      normalized[cleanKey] = String(v ?? '').trim();
    }
    return normalized;
  });
}

export function exportReportPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(22, 163, 74);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text('TYPING CENTER PRO', 14, 11);
  doc.setFontSize(10);
  doc.text(title, 14, 18);

  doc.setTextColor(55, 65, 81);
  doc.setFontSize(9);
  doc.text(subtitle, 14, 31);

  autoTable(doc, {
    startY: 36,
    head: [headers],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [247, 250, 247] },
  });

  doc.save(`${filename}.pdf`);
}

export const COMPANY_BRAND = {
  nameEn: 'Dar Altamayuz',
  taglineEn: 'for Printing, Translation & Design',
  fullNameEn: 'Dar Altamayuz for Printing, Translation & Design',
  nameAr: 'دار التميز',
  taglineAr: 'للطباعة والترجمة والتصميم',
  fullNameAr: 'دار التميز للطباعة والترجمة والتصميم',
  crNumber: '236678',
  mobile: '+974 71441550',
  tel: '+974 40020574',
  addressEn: 'Doha - Qatar',
  addressAr: 'الدوحة - قطر',
  logoUrl: '/assets/dar_altamayuz_logo.png',
  sealUrl: '/assets/dar_altamayuz_seal.png',
};

const isGenericOrDarEn = (value: string | undefined) => {
  const clean = (value ?? '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === 'typing center pro') return true;
  return clean.includes('dar al') && clean.includes('tamayuz');
};

const isGenericOrDarAr = (value: string | undefined) => {
  const clean = (value ?? '').trim();
  if (!clean) return true;
  if (clean === 'مركز الطباعة المحترف') return true;
  return clean.includes('دار التميز');
};

export function resolveInvoiceBrand(settings: CenterSettings) {
  const useCustomEn = !isGenericOrDarEn(settings.companyNameEn);
  const useCustomAr = !isGenericOrDarAr(settings.companyNameAr);
  const cleanCr = (settings.crNumber ?? '').replace(/^(c\.?r\.?\s*:?\s*)/i, '').trim();
  const cleanPhone = (settings.phone ?? '').trim();

  return {
    nameEn: useCustomEn ? settings.companyNameEn.trim() : COMPANY_BRAND.nameEn,
    taglineEn: useCustomEn ? '' : COMPANY_BRAND.taglineEn,
    fullNameEn: useCustomEn ? settings.companyNameEn.trim() : COMPANY_BRAND.fullNameEn,
    nameAr: useCustomAr ? settings.companyNameAr.trim() : COMPANY_BRAND.nameAr,
    taglineAr: useCustomAr ? '' : COMPANY_BRAND.taglineAr,
    fullNameAr: useCustomAr ? settings.companyNameAr.trim() : COMPANY_BRAND.fullNameAr,
    crNumber: cleanCr || COMPANY_BRAND.crNumber,
    mobile: cleanPhone || COMPANY_BRAND.mobile,
    tel: COMPANY_BRAND.tel,
    addressEn: (settings.addressEn ?? '').trim() || COMPANY_BRAND.addressEn,
    addressAr: (settings.addressAr ?? '').trim() || COMPANY_BRAND.addressAr,
    logoUrl: COMPANY_BRAND.logoUrl,
    sealUrl: COMPANY_BRAND.sealUrl,
    footerNote:
      (settings.thermalFooterNote ?? '').trim() ||
      'Thank you for your business · شكراً لتعاملكم معنا',
  };
}

function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function renderArabicHeaderDataUrl(brand: ReturnType<typeof resolveInvoiceBrand>): Promise<string | null> {
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
    const canvas = document.createElement('canvas');
    const scale = 3;
    const width = 320;
    const height = 104;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, width, height);
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';

    const fontStack = "'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif";
    ctx.fillStyle = '#14532D';
    ctx.font = `800 22px ${fontStack}`;
    ctx.fillText(brand.nameAr, width - 2, 4);

    if (brand.taglineAr) {
      ctx.fillStyle = '#374151';
      ctx.font = `700 13.5px ${fontStack}`;
      ctx.fillText(brand.taglineAr, width - 2, 34);
    }

    ctx.fillStyle = '#4B5563';
    ctx.font = `600 11.5px ${fontStack}`;
    ctx.fillText(`س.ت : ${brand.crNumber}  |  ${brand.addressAr}`, width - 2, brand.taglineAr ? 58 : 38);
    ctx.fillText(
      `جوال : ${brand.mobile.replace('+974 ', '')}  |  هاتف : ${brand.tel.replace('+974 ', '')}`,
      width - 2,
      brand.taglineAr ? 77 : 57
    );

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

const hasUnicodeText = (text: string) => /[^\x00-\xFF]/.test(text);
const hasArabicText = (text: string) =>
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);

interface RenderedTextImage {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

async function renderUnicodeTextDataUrl(
  text: string,
  opts: {
    maxWidthMm: number;
    fontSizePt: number;
    fontWeight?: number | string;
    color?: string;
    align?: 'left' | 'right' | 'center';
    lineHeight?: number;
  }
): Promise<RenderedTextImage | null> {
  try {
    const clean = text.trim();
    if (!clean) return null;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
    const pxPerMm = 12;
    const isArabic = hasArabicText(clean);
    const fontPx = opts.fontSizePt * (isArabic ? 0.4 : 0.36) * pxPerMm;
    const maxWidthPx = Math.max(24, Math.floor(opts.maxWidthMm * pxPerMm));
    const lineHeightPx = Math.ceil(fontPx * (opts.lineHeight ?? 1.5));
    const fontFamily = `'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif`;
    const fontSpec = `${opts.fontWeight ?? 600} ${fontPx.toFixed(1)}px ${fontFamily}`;

    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) return null;
    measureCtx.font = fontSpec;
    measureCtx.direction = isArabic ? 'rtl' : 'ltr';

    const paragraphs = clean.split(/\r?\n/);
    const lines: string[] = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const candidate = `${current} ${words[i]}`;
        if (measureCtx.measureText(candidate).width <= maxWidthPx - 6) {
          current = candidate;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    if (lines.length === 0) return null;

    const canvas = document.createElement('canvas');
    canvas.width = maxWidthPx;
    canvas.height = Math.max(lineHeightPx + 4, lines.length * lineHeightPx + 4);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = fontSpec;
    ctx.fillStyle = opts.color ?? '#111827';
    ctx.direction = isArabic ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    const align = opts.align ?? 'left';
    ctx.textAlign = align;
    const drawX =
      align === 'right' ? canvas.width - 2 : align === 'center' ? canvas.width / 2 : 2;

    lines.forEach((line, idx) => {
      ctx.fillText(line, drawX, 2 + lineHeightPx * idx + lineHeightPx / 2);
    });

    return {
      dataUrl: canvas.toDataURL('image/png'),
      widthMm: canvas.width / pxPerMm,
      heightMm: canvas.height / pxPerMm,
    };
  } catch {
    return null;
  }
}

export async function exportInvoicePDF(
  invoice: Invoice,
  items: InvoiceItem[],
  staffName: string,
  settings: CenterSettings,
  showStamp = true
): Promise<void> {
  const brand = resolveInvoiceBrand(settings);
  const customerDisplay = invoice.customerName || 'Walk-in Customer';
  const notesDisplay = invoice.notes || 'Printing, Translation & Typing Center Services';
  const staffDisplay = `Handled by: ${staffName}`;

  const [logoImg, sealImg, arabicHeaderData, custImg, staffImg, notesImg, ...itemDescImgs] =
    await Promise.all([
      loadImageAsDataUrl(brand.logoUrl),
      loadImageAsDataUrl(brand.sealUrl),
      renderArabicHeaderDataUrl(brand),
      hasUnicodeText(customerDisplay)
        ? renderUnicodeTextDataUrl(customerDisplay, {
            maxWidthMm: 80,
            fontSizePt: 9.8,
            fontWeight: 700,
            color: '#111827',
            align: 'left',
          })
        : Promise.resolve(null),
      hasUnicodeText(staffDisplay)
        ? renderUnicodeTextDataUrl(staffDisplay, {
            maxWidthMm: 80,
            fontSizePt: 9.2,
            fontWeight: 700,
            color: '#111827',
            align: 'left',
          })
        : Promise.resolve(null),
      hasUnicodeText(notesDisplay)
        ? renderUnicodeTextDataUrl(notesDisplay, {
            maxWidthMm: 80,
            fontSizePt: 8.2,
            fontWeight: 500,
            color: '#374151',
            align: 'left',
          })
        : Promise.resolve(null),
      ...items.map((item) =>
        hasUnicodeText(item.serviceNameEn)
          ? renderUnicodeTextDataUrl(item.serviceNameEn, {
              maxWidthMm: 72,
              fontSizePt: 8.5,
              fontWeight: 600,
              color: '#1F2937',
              align: 'left',
            })
          : Promise.resolve(null)
      ),
    ]);

  const doc = new jsPDF();

  // Top emerald & gold accent bar
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, 210, 6, 'F');
  doc.setFillColor(234, 179, 8);
  doc.rect(0, 6, 210, 1.8, 'F');

  // Center transparent logo (exact aspect ratio preserved, zero black background)
  if (logoImg) {
    const logoH = 23;
    const logoW = (logoImg.width / logoImg.height) * logoH;
    doc.addImage(logoImg.dataUrl, 'PNG', 105 - logoW / 2, 11.5, logoW, logoH);
  }

  // Left English company header (bounded to 70mm maxWidth so it never touches the center logo)
  doc.setTextColor(20, 83, 45);
  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  const enLines = doc.splitTextToSize(brand.nameEn.toUpperCase(), 70);
  doc.text(enLines, 14, 17);
  let enY = 17 + enLines.length * 5.2;
  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(55, 65, 81);
  if (brand.taglineEn) {
    const tagLines = doc.splitTextToSize(brand.taglineEn, 70);
    doc.text(tagLines, 14, enY);
    enY += tagLines.length * 4.4;
  }
  doc.setFontSize(7.8);
  doc.text(`C.R: ${brand.crNumber}  |  ${brand.addressEn}`, 14, enY + 0.8);
  doc.text(`Mob: ${brand.mobile}  |  Tel: ${brand.tel}`, 14, enY + 5);

  // Right Arabic company header (rendered cleanly via browser native Arabic shaping)
  if (arabicHeaderData) {
    doc.addImage(arabicHeaderData, 'PNG', 124, 11, 72, 23.4);
  } else {
    doc.setTextColor(20, 83, 45);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(brand.addressEn, 196, 19, { align: 'right' });
  }

  // Modern Invoice Meta Strip directly underneath bilingual header
  doc.setFillColor(247, 250, 247);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(14, 39, 182, 16, 2, 2, 'FD');

  doc.setTextColor(20, 83, 45);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('SERVICE INVOICE', 18, 45);
  doc.setTextColor(17, 24, 39);
  doc.setFontSize(12);
  doc.text(invoice.invoiceNumber, 18, 51.5);

  doc.setTextColor(75, 85, 99);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDateTime(invoice.invoiceDate, 'en')}`, 192, 45, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  if (invoice.status === 'Paid') {
    doc.setTextColor(21, 128, 61);
  } else if (invoice.status === 'Partially Paid') {
    doc.setTextColor(180, 83, 9);
  } else if (invoice.status === 'Cancelled' || invoice.status === 'Refunded') {
    doc.setTextColor(220, 38, 38);
  } else {
    doc.setTextColor(31, 41, 55);
  }
  doc.text(`STATUS: ${invoice.status.toUpperCase()}`, 192, 51.5, { align: 'right' });

  // Measure Bill To & Invoice Details boxes dynamically so wrapped Arabic names never overlap
  const billToNameH = custImg ? custImg.heightMm : 4.8;
  const detailsStaffH = staffImg ? staffImg.heightMm : 4.8;
  const detailsNotesH = notesImg ? notesImg.heightMm : 4.2;
  const metaBoxH = Math.max(
    21,
    13.2 + billToNameH,
    8.5 + detailsStaffH + detailsNotesH + 3.2
  );

  // Bill To & Details
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(14, 59, 88, metaBoxH, 2, 2, 'FD');
  doc.roundedRect(108, 59, 88, metaBoxH, 2, 2, 'FD');

  doc.setTextColor(107, 114, 128);
  doc.setFontSize(7.2);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 18, 64.5);
  doc.text('INVOICE DETAILS', 112, 64.5);

  if (custImg) {
    doc.addImage(custImg.dataUrl, 'PNG', 18, 66.4, custImg.widthMm, custImg.heightMm);
  } else {
    doc.setTextColor(17, 24, 39);
    doc.setFontSize(9.5);
    doc.text(customerDisplay, 18, 70);
  }
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const custMetaY = custImg ? 66.4 + custImg.heightMm + 3.6 : 75.5;
  doc.text(
    [
      invoice.customerMobile ? `Mob: ${invoice.customerMobile}` : '',
      invoice.customerQid ? `QID: ${invoice.customerQid}` : '',
    ]
      .filter(Boolean)
      .join('  ·  ') || 'Walk-in POS Sale',
    18,
    custMetaY
  );

  if (staffImg) {
    doc.addImage(staffImg.dataUrl, 'PNG', 112, 66.4, staffImg.widthMm, staffImg.heightMm);
  } else {
    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.text(staffDisplay, 112, 70);
  }
  const notesY = staffImg ? 66.4 + staffImg.heightMm + 1 : 72.2;
  if (notesImg) {
    doc.addImage(notesImg.dataUrl, 'PNG', 112, notesY, notesImg.widthMm, notesImg.heightMm);
  } else {
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(notesDisplay, 112, staffImg ? notesY + 3.2 : 75.5, { maxWidth: 80 });
  }

  autoTable(doc, {
    startY: 59 + metaBoxH + 5,
    head: [['#', 'Service Description', 'Qty', 'Gov Fee', 'Service Fee', 'Addl.', 'Disc.', 'Total (QAR)']],
    body: items.map((item, i) => [
      String(i + 1).padStart(2, '0'),
      itemDescImgs[i] ? '' : item.serviceNameEn,
      item.quantity,
      formatNumber(item.governmentFee),
      formatNumber(item.serviceCharge),
      formatNumber(item.additionalCharge),
      formatNumber(item.discount),
      formatNumber(item.lineTotal),
    ]),
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 3 },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const img = itemDescImgs[data.row.index];
        if (img && data.column.index === 1) {
          data.cell.styles.minCellHeight = Math.max(8, img.heightMm + 3);
        }
      }
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        const img = itemDescImgs[data.row.index];
        if (img) {
          const maxW = Math.max(10, data.cell.width - 4);
          const scale = Math.min(1, maxW / img.widthMm);
          const w = img.widthMm * scale;
          const h = img.heightMm * scale;
          const drawY = data.cell.y + Math.max(1.5, (data.cell.height - h) / 2);
          doc.addImage(img.dataUrl, 'PNG', data.cell.x + 2, drawY, w, h);
        }
      }
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'center', cellWidth: 12 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 138;
  const boxTop = finalY + 8;

  // Totals box on right
  doc.setFillColor(247, 250, 247);
  doc.roundedRect(120, boxTop, 76, 44, 2, 2, 'F');
  doc.setTextColor(75, 85, 99);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Government Fees:', 124, boxTop + 7);
  doc.text(formatQAR(invoice.subtotalGovFee), 192, boxTop + 7, { align: 'right' });
  doc.text('Service & Additional:', 124, boxTop + 13);
  doc.text(formatQAR(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge), 192, boxTop + 13, { align: 'right' });
  doc.setTextColor(220, 38, 38);
  doc.text('Discount:', 124, boxTop + 19);
  doc.text(`- ${formatQAR(invoice.totalDiscount)}`, 192, boxTop + 19, { align: 'right' });

  doc.setFillColor(20, 83, 45);
  doc.rect(120, boxTop + 23, 76, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL:', 124, boxTop + 29);
  doc.text(formatQAR(invoice.totalAmount), 192, boxTop + 29, { align: 'right' });

  doc.setFontSize(9);
  doc.setTextColor(22, 163, 74);
  doc.text('Paid:', 124, boxTop + 37);
  doc.text(formatQAR(invoice.paidAmount), 192, boxTop + 37, { align: 'right' });
  doc.setTextColor(220, 38, 38);
  doc.text('Balance Due:', 124, boxTop + 42);
  doc.text(formatQAR(invoice.dueAmount), 192, boxTop + 42, { align: 'right' });

  // Official transparent blue company seal + PAID stamp on left
  if (showStamp && sealImg) {
    const sealW = 50;
    const sealH = (sealImg.height / sealImg.width) * sealW;
    doc.addImage(sealImg.dataUrl, 'PNG', 16, boxTop + 1, sealW, sealH);
  }
  if (showStamp && invoice.status === 'Paid') {
    doc.setDrawColor(22, 163, 74);
    doc.setLineWidth(1);
    doc.roundedRect(70, boxTop + 9, 34, 15, 2, 2, 'S');
    doc.setLineWidth(0.35);
    doc.roundedRect(71.2, boxTop + 10.2, 31.6, 12.6, 1.5, 1.5, 'S');
    doc.setTextColor(22, 163, 74);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('PAID', 87, boxTop + 19.2, { align: 'center' });
  } else if (showStamp && invoice.status === 'Partially Paid') {
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.9);
    doc.roundedRect(68, boxTop + 10, 38, 12, 2, 2, 'S');
    doc.setTextColor(217, 119, 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('PARTIALLY PAID', 87, boxTop + 17.5, { align: 'center' });
  } else if (showStamp && (invoice.status === 'Refunded' || invoice.status === 'Cancelled')) {
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.9);
    doc.roundedRect(68, boxTop + 10, 38, 12, 2, 2, 'S');
    doc.setTextColor(220, 38, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(invoice.status.toUpperCase(), 87, boxTop + 17.5, { align: 'center' });
  }

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.3);
  doc.line(16, boxTop + 40, 74, boxTop + 40);
  doc.setTextColor(107, 114, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Authorized Stamp & Signature', 16, boxTop + 44);

  // Footer
  doc.setDrawColor(229, 231, 235);
  doc.line(14, 276, 196, 276);
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `${brand.fullNameEn}  ·  C.R: ${brand.crNumber}  ·  Mob: ${brand.mobile}  ·  Tel: ${brand.tel}  ·  ${brand.addressEn}`,
    105,
    282,
    { align: 'center' }
  );

  doc.save(`${invoice.invoiceNumber}-A4.pdf`);
}

async function renderCenteredArabicTextDataUrl(
  text: string,
  color = '#111827',
  fontSize = 18,
  width = 300,
  height = 30
): Promise<string | null> {
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, width, height);
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `700 ${fontSize}px 'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif`;
    ctx.fillText(text, width / 2, height / 2);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function exportThermalReceiptPDF(
  invoice: Invoice,
  items: InvoiceItem[],
  staffName: string,
  settings: CenterSettings,
  showStamp = true
): Promise<void> {
  const brand = resolveInvoiceBrand(settings);
  const custText = invoice.customerName || 'Walk-in Customer';
  const [logoImg, sealImg, arNameImg, paidArImg, custImg, staffImg, ...itemDescImgs] =
    await Promise.all([
      loadImageAsDataUrl(brand.logoUrl),
      loadImageAsDataUrl(brand.sealUrl),
      renderCenteredArabicTextDataUrl(brand.fullNameAr, '#111827', 16, 300, 28),
      renderCenteredArabicTextDataUrl('مدفوع', '#15803D', 14, 100, 22),
      hasUnicodeText(custText)
        ? renderUnicodeTextDataUrl(custText, {
            maxWidthMm: 50,
            fontSizePt: 7.4,
            fontWeight: 700,
            color: '#111827',
            align: 'right',
          })
        : Promise.resolve(null),
      hasUnicodeText(staffName)
        ? renderUnicodeTextDataUrl(staffName, {
            maxWidthMm: 50,
            fontSizePt: 7.4,
            fontWeight: 600,
            color: '#111827',
            align: 'right',
          })
        : Promise.resolve(null),
      ...items.map((it, idx) =>
        hasUnicodeText(it.serviceNameEn)
          ? renderUnicodeTextDataUrl(`${idx + 1}. ${it.serviceNameEn} (x${it.quantity})`, {
              maxWidthMm: 69,
              fontSizePt: 7.3,
              fontWeight: 700,
              color: '#111827',
              align: 'left',
            })
          : Promise.resolve(null)
      ),
    ]);

  // Pre-measure height accurately so the 80mm receipt PDF fits tightly on a single strip
  const tempDoc = new jsPDF({ unit: 'mm', format: [80, 200] });
  tempDoc.setFont('courier', 'bold');
  tempDoc.setFontSize(7.5);
  let itemsHeight = 0;
  items.forEach((it, idx) => {
    const img = itemDescImgs[idx];
    if (img) {
      itemsHeight += img.heightMm + 4.8;
    } else {
      const wrapped = tempDoc.splitTextToSize(`${idx + 1}. ${it.serviceNameEn} (x${it.quantity})`, 68);
      itemsHeight += wrapped.length * 3.4 + 4.2;
    }
  });
  const custExtraH = custImg ? Math.max(0, custImg.heightMm - 3) : 0;
  const staffExtraH = staffImg ? Math.max(0, staffImg.heightMm - 3) : 0;
  const extraMobileH = invoice.customerMobile ? 3.8 : 0;
  const stampH = showStamp ? 22 : 0;
  const pageH = Math.max(115, 72 + extraMobileH + custExtraH + staffExtraH + itemsHeight + 30 + stampH + 10);

  const doc = new jsPDF({ unit: 'mm', format: [80, pageH] });
  const cx = 40;
  const left = 5;
  const right = 75;
  let y = 6;

  const drawDashedLine = () => {
    doc.setDrawColor(156, 163, 175);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(left, y, right, y);
    doc.setLineDashPattern([], 0);
    y += 3.5;
  };

  if (logoImg) {
    const logoH = 14;
    const logoW = (logoImg.width / logoImg.height) * logoH;
    doc.addImage(logoImg.dataUrl, 'PNG', cx - logoW / 2, y, logoW, logoH);
    y += logoH + 3.5;
  }

  doc.setTextColor(20, 83, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(brand.nameEn, cx, y, { align: 'center' });
  y += 3.8;

  if (brand.taglineEn) {
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(brand.taglineEn, cx, y, { align: 'center' });
    y += 3;
  }

  if (arNameImg) {
    doc.addImage(arNameImg, 'PNG', cx - 32, y - 1, 64, 6);
    y += 6.2;
  }

  doc.setTextColor(75, 85, 99);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.text(`C.R: ${brand.crNumber} · ${brand.addressEn}`, cx, y, { align: 'center' });
  y += 3.2;
  doc.setTextColor(31, 41, 55);
  doc.setFont('courier', 'bold');
  doc.text(`Mob: ${brand.mobile} · Tel: ${brand.tel}`, cx, y, { align: 'center' });
  y += 3.5;

  drawDashedLine();

  doc.setFontSize(7.4);
  const drawKV = (k: string, v: string, bold = false, unicodeImg?: RenderedTextImage | null) => {
    doc.setFont('courier', 'normal');
    doc.setTextColor(55, 65, 81);
    doc.text(k, left, y);
    if (unicodeImg) {
      doc.addImage(
        unicodeImg.dataUrl,
        'PNG',
        right - unicodeImg.widthMm,
        y - 2.6,
        unicodeImg.widthMm,
        unicodeImg.heightMm
      );
      y += Math.max(3.8, unicodeImg.heightMm + 1.1);
    } else {
      doc.setFont('courier', bold ? 'bold' : 'normal');
      doc.setTextColor(17, 24, 39);
      doc.text(v, right, y, { align: 'right' });
      y += 3.8;
    }
  };

  drawKV('Inv #:', invoice.invoiceNumber, true);
  drawKV('Date:', invoice.invoiceDate.slice(0, 16).replace('T', ' '));
  drawKV('Customer:', custText.slice(0, 26), false, custImg);
  if (invoice.customerMobile) {
    drawKV('Mobile:', invoice.customerMobile);
  }
  drawKV('Staff:', staffName.slice(0, 26), false, staffImg);

  y += 0.5;
  drawDashedLine();

  items.forEach((it, idx) => {
    const img = itemDescImgs[idx];
    if (img) {
      doc.addImage(img.dataUrl, 'PNG', left, y - 2.4, img.widthMm, img.heightMm);
      y += img.heightMm + 0.8;
    } else {
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(17, 24, 39);
      const wrapped = doc.splitTextToSize(`${idx + 1}. ${it.serviceNameEn} (x${it.quantity})`, 69);
      doc.text(wrapped, left, y);
      y += wrapped.length * 3.4;
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(75, 85, 99);
    doc.text(`Gov:${it.governmentFee} + Svc:${it.serviceCharge + it.additionalCharge}`, left, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(17, 24, 39);
    doc.text(it.lineTotal.toFixed(2), right, y, { align: 'right' });
    y += 4.2;
  });

  drawDashedLine();

  doc.setFontSize(7.3);
  doc.setFont('courier', 'normal');
  doc.setTextColor(55, 65, 81);
  doc.text('Gov Fees:', left, y);
  doc.text(`${invoice.subtotalGovFee.toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 3.6;

  doc.text('Service Fee:', left, y);
  doc.text(`${(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge).toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 3.6;

  doc.text('Discount:', left, y);
  doc.text(`-${invoice.totalDiscount.toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 4.2;

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(20, 83, 45);
  doc.text('TOTAL:', left, y);
  doc.text(`${invoice.totalAmount.toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 4;

  doc.setFontSize(7.5);
  doc.setTextColor(21, 128, 61);
  doc.text('PAID:', left, y);
  doc.text(`${invoice.paidAmount.toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 3.6;

  doc.setTextColor(220, 38, 38);
  doc.text('DUE:', left, y);
  doc.text(`${invoice.dueAmount.toFixed(2)} QAR`, right, y, { align: 'right' });
  y += 3.5;

  drawDashedLine();

  if (showStamp) {
    const stampCenterY = y + 9;
    const isPaid = invoice.status === 'Paid';
    const sealW = 28;
    const sealH = sealImg ? (sealImg.height / sealImg.width) * sealW : 17;
    if (sealImg) {
      const sealX = isPaid || invoice.status !== 'Draft' ? 14 : cx - sealW / 2;
      doc.addImage(sealImg.dataUrl, 'PNG', sealX, stampCenterY - sealH / 2, sealW, sealH);
    }
    if (isPaid) {
      doc.setDrawColor(22, 163, 74);
      doc.setLineWidth(0.65);
      doc.roundedRect(46, stampCenterY - 5.5, 21, 11, 1.2, 1.2, 'S');
      doc.setTextColor(21, 128, 61);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('PAID', 56.5, stampCenterY - 0.5, { align: 'center' });
      if (paidArImg) {
        doc.addImage(paidArImg, 'PNG', 49.5, stampCenterY + 0.5, 14, 3.1);
      }
    } else if (invoice.status === 'Partially Paid') {
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.6);
      doc.roundedRect(45, stampCenterY - 4.5, 23, 9, 1.2, 1.2, 'S');
      doc.setTextColor(180, 83, 9);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text('PARTIAL PAID', 56.5, stampCenterY + 1, { align: 'center' });
    } else if (invoice.status === 'Refunded' || invoice.status === 'Cancelled') {
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(0.6);
      doc.roundedRect(45, stampCenterY - 4.5, 23, 9, 1.2, 1.2, 'S');
      doc.setTextColor(220, 38, 38);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text(invoice.status.toUpperCase(), 56.5, stampCenterY + 1, { align: 'center' });
    }
    y += 20;
  }

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(75, 85, 99);
  doc.text('Thank you for your business', cx, y + 2, { align: 'center' });

  doc.save(`${invoice.invoiceNumber}-80mm.pdf`);
}

export function normalizeWhatsAppPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = `974${digits}`;
  return digits;
}

export function buildInvoiceWhatsAppMessage(
  invoice: Invoice,
  items: InvoiceItem[],
  staffName: string,
  settings: CenterSettings
): string {
  const brand = resolveInvoiceBrand(settings);
  const lines: string[] = [
    `*${brand.fullNameEn}*`,
    brand.fullNameAr,
    `C.R: ${brand.crNumber} · Mob: ${brand.mobile}`,
    `Tel: ${brand.tel} · ${brand.addressEn}`,
    '------------------------',
    `*INVOICE: ${invoice.invoiceNumber}*`,
    `Date: ${invoice.invoiceDate.slice(0, 16).replace('T', ' ')}`,
    `Customer: ${invoice.customerName}`,
    invoice.customerMobile ? `Mobile: ${invoice.customerMobile}` : '',
    `Handled by: ${staffName}`,
    `Status: ${invoice.status}${invoice.status === 'Paid' ? ' ✅' : ''}`,
    '------------------------',
  ].filter(Boolean);

  if (items.length > 0) {
    lines.push('*Services:*');
    items.forEach((it, idx) => {
      lines.push(
        `${idx + 1}. ${it.serviceNameEn} (x${it.quantity}) — QAR ${formatNumber(it.lineTotal)}`
      );
    });
    lines.push('------------------------');
  }

  const serviceRev = Math.max(
    0,
    invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge - invoice.totalDiscount
  );

  lines.push(`Gov Fee: ${formatQAR(invoice.subtotalGovFee)}`);
  lines.push(`Service Fee: ${formatQAR(serviceRev)}`);
  if (invoice.totalDiscount > 0) {
    lines.push(`Discount: - ${formatQAR(invoice.totalDiscount)}`);
  }
  lines.push(`*Total: ${formatQAR(invoice.totalAmount)}*`);
  lines.push(`Paid: ${formatQAR(invoice.paidAmount)}`);
  lines.push(`Due: ${formatQAR(invoice.dueAmount)}`);
  if (invoice.notes) {
    lines.push(`Note: ${invoice.notes}`);
  }
  lines.push('------------------------');
  lines.push(brand.footerNote);

  return lines.join('\n');
}

export function buildInvoiceWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

