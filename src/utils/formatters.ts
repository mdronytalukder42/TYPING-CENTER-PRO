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

export function exportInvoicePDF(
  invoice: Invoice,
  items: InvoiceItem[],
  staffName: string,
  settings: CenterSettings
) {
  const doc = new jsPDF();
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(settings.companyNameEn, 14, 15);
  doc.setFontSize(9);
  doc.text(`${settings.addressEn} · ${settings.phone} · ${settings.crNumber}`, 14, 23);

  doc.setFontSize(14);
  doc.text('TAX / SERVICE INVOICE', 196, 15, { align: 'right' });
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, 196, 23, { align: 'right' });

  doc.setTextColor(31, 41, 55);
  doc.setFontSize(10);
  doc.text(`Customer: ${invoice.customerName}`, 14, 42);
  doc.text(`Mobile: ${invoice.customerMobile}`, 14, 48);
  if (invoice.customerQid) {
    doc.text(`QID: ${invoice.customerQid}`, 14, 54);
  }

  doc.text(`Date: ${formatDateTime(invoice.invoiceDate, 'en')}`, 130, 42);
  doc.text(`Assigned Staff: ${staffName}`, 130, 48);
  doc.text(`Status: ${invoice.status}`, 130, 54);

  autoTable(doc, {
    startY: 62,
    head: [['Service', 'Qty', 'Gov Fee (QAR)', 'Service Fee (QAR)', 'Addl. (QAR)', 'Discount', 'Line Total']],
    body: items.map((item) => [
      item.serviceNameEn,
      item.quantity,
      formatNumber(item.governmentFee),
      formatNumber(item.serviceCharge),
      formatNumber(item.additionalCharge),
      formatNumber(item.discount),
      formatNumber(item.lineTotal),
    ]),
    headStyles: { fillColor: [22, 163, 74], textColor: 255 },
    styles: { fontSize: 9 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
  doc.setFontSize(10);
  doc.text(`Government Fees Subtotal: ${formatQAR(invoice.subtotalGovFee)}`, 130, finalY + 10);
  doc.text(`Service Revenue Subtotal: ${formatQAR(invoice.subtotalServiceCharge + invoice.subtotalAdditionalCharge)}`, 130, finalY + 16);
  doc.text(`Total Discount: - ${formatQAR(invoice.totalDiscount)}`, 130, finalY + 22);
  doc.setFontSize(12);
  doc.text(`Total Amount: ${formatQAR(invoice.totalAmount)}`, 130, finalY + 30);
  doc.setFontSize(10);
  doc.text(`Paid Amount: ${formatQAR(invoice.paidAmount)}`, 130, finalY + 37);
  doc.text(`Due Amount: ${formatQAR(invoice.dueAmount)}`, 130, finalY + 43);

  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(settings.thermalFooterNote, 14, 282);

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
  const lines: string[] = [
    `*${settings.companyNameEn}*`,
    settings.companyNameAr ? settings.companyNameAr : '',
    settings.phone ? `Tel: ${settings.phone}` : '',
    '------------------------',
    `*INVOICE: ${invoice.invoiceNumber}*`,
    `Date: ${invoice.invoiceDate.slice(0, 16).replace('T', ' ')}`,
    `Customer: ${invoice.customerName}`,
    invoice.customerMobile ? `Mobile: ${invoice.customerMobile}` : '',
    `Handled by: ${staffName}`,
    `Status: ${invoice.status}`,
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
  lines.push(settings.thermalFooterNote || 'Thank you for your business!');

  return lines.join('\n');
}

export function buildInvoiceWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

