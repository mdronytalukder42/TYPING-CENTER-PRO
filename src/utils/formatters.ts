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
  logoUrl: '/assets/aistudio/image_a1ee1256.png',
  sealUrl: '/assets/aistudio/image_a01290c7.png',
};

const isGenericName = (value: string | undefined, genericList: string[]) => {
  const clean = (value ?? '').trim().toLowerCase();
  return !clean || genericList.includes(clean);
};

export function resolveInvoiceBrand(settings: CenterSettings) {
  const useCustomEn = !isGenericName(settings.companyNameEn, ['typing center pro']);
  const useCustomAr = !isGenericName(settings.companyNameAr, ['مركز الطباعة المحترف']);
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

function loadImageAsDataUrl(url: string, removeWhiteBg = false): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        if (removeWhiteBg) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            // Make bright white/near-white scanned paper pixels transparent
            if (r > 215 && g > 215 && b > 215) {
              d[i + 3] = 0;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function exportInvoicePDF(
  invoice: Invoice,
  items: InvoiceItem[],
  staffName: string,
  settings: CenterSettings
): Promise<void> {
  const brand = resolveInvoiceBrand(settings);
  const [logoData, sealData] = await Promise.all([
    loadImageAsDataUrl(brand.logoUrl, false),
    loadImageAsDataUrl(brand.sealUrl, true),
  ]);

  const doc = new jsPDF();

  // Top emerald & gold accent bar
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, 210, 6, 'F');
  doc.setFillColor(234, 179, 8);
  doc.rect(0, 6, 210, 1.8, 'F');

  // Header brand block
  if (logoData) {
    doc.addImage(logoData, 'PNG', 93, 11, 24, 24);
  }

  doc.setTextColor(20, 83, 45);
  doc.setFontSize(13.5);
  doc.setFont('helvetica', 'bold');
  doc.text(brand.nameEn.toUpperCase(), 14, 19);
  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(55, 65, 81);
  if (brand.taglineEn) {
    doc.text(brand.taglineEn, 14, 24.5);
  }
  doc.text(`C.R: ${brand.crNumber}  |  ${brand.addressEn}`, 14, 29.5);
  doc.text(`Mob: ${brand.mobile}  |  Tel: ${brand.tel}`, 14, 34);

  // Right side invoice meta (jsPDF default fonts do not shape Arabic glyphs cleanly)
  doc.setTextColor(20, 83, 45);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('SERVICE INVOICE', 196, 19, { align: 'right' });
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(invoice.invoiceNumber, 196, 25, { align: 'right' });
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(75, 85, 99);
  doc.text(`Date: ${formatDateTime(invoice.invoiceDate, 'en')}`, 196, 30, { align: 'right' });
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 196, 34.5, { align: 'right' });

  doc.setDrawColor(229, 231, 235);
  doc.line(14, 39, 196, 39);

  // Bill To & Details
  doc.setFillColor(247, 250, 247);
  doc.roundedRect(14, 43, 88, 22, 2, 2, 'F');
  doc.roundedRect(108, 43, 88, 22, 2, 2, 'F');

  doc.setTextColor(107, 114, 128);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 18, 49);
  doc.text('INVOICE DETAILS', 112, 49);

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(10);
  doc.text(invoice.customerName || 'Walk-in Customer', 18, 54.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    [invoice.customerMobile ? `Mob: ${invoice.customerMobile}` : '', invoice.customerQid ? `QID: ${invoice.customerQid}` : '']
      .filter(Boolean)
      .join('  ·  ') || 'Walk-in POS Sale',
    18,
    60
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Handled by: ${staffName}`, 112, 54.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(invoice.notes || 'Printing, Translation & Typing Center Services', 112, 60, { maxWidth: 80 });

  autoTable(doc, {
    startY: 71,
    head: [['#', 'Service Description', 'Qty', 'Gov Fee', 'Service Fee', 'Addl.', 'Disc.', 'Total (QAR)']],
    body: items.map((item, i) => [
      String(i + 1).padStart(2, '0'),
      item.serviceNameEn,
      item.quantity,
      formatNumber(item.governmentFee),
      formatNumber(item.serviceCharge),
      formatNumber(item.additionalCharge),
      formatNumber(item.discount),
      formatNumber(item.lineTotal),
    ]),
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 3 },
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

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 125;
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

  // Official Blue Company Seal + PAID Stamp on left
  if (sealData) {
    doc.addImage(sealData, 'PNG', 16, boxTop + 2, 50, 31);
  }
  if (invoice.status === 'Paid') {
    doc.setDrawColor(22, 163, 74);
    doc.setLineWidth(1);
    doc.roundedRect(70, boxTop + 9, 34, 15, 2, 2, 'S');
    doc.setLineWidth(0.35);
    doc.roundedRect(71.2, boxTop + 10.2, 31.6, 12.6, 1.5, 1.5, 'S');
    doc.setTextColor(22, 163, 74);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('PAID', 87, boxTop + 19.2, { align: 'center' });
  } else if (invoice.status === 'Partially Paid') {
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.9);
    doc.roundedRect(68, boxTop + 10, 38, 12, 2, 2, 'S');
    doc.setTextColor(217, 119, 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('PARTIALLY PAID', 87, boxTop + 17.5, { align: 'center' });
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

  doc.save(`${invoice.invoiceNumber}.pdf`);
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

