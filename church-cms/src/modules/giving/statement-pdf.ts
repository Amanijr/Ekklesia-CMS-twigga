import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { StatementSnapshot } from './statement-types';

function formatMajor(amountMinor: number, currency: string): string {
  const major = (amountMinor / 100).toFixed(2);
  return `${currency} ${major}`;
}

/** Helvetica/WinAnsi — strip characters standard fonts cannot encode. */
function pdfSafe(text: string): string {
  return text
    .replace(/\u2192/g, 'to')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '?');
}

/** Build a printable personal giving statement PDF from an immutable snapshot. */
export async function buildStatementPdf(
  snapshot: StatementSnapshot,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawText = (
    text: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: ReturnType<typeof rgb>;
      x?: number;
    } = {},
  ) => {
    const size = opts.size ?? 10;
    const used = opts.bold ? fontBold : font;
    page.drawText(pdfSafe(text), {
      x: opts.x ?? margin,
      y: y - size,
      size,
      font: used,
      color: opts.color ?? rgb(0.12, 0.12, 0.12),
      maxWidth: contentWidth,
    });
    y -= size + 4;
  };

  drawText(snapshot.churchName, { size: 16, bold: true });
  drawText('Personal giving statement', { size: 12, bold: true });
  y -= 6;
  drawText(`Member: ${snapshot.memberDisplayName}`);
  if (snapshot.memberCode) {
    drawText(`Member code: ${snapshot.memberCode}`);
  }
  drawText(`Period: ${snapshot.periodFrom} to ${snapshot.periodTo}`);
  drawText(`Generated: ${snapshot.generatedAt.slice(0, 10)}`);
  y -= 8;

  drawText(
    'Official verified gifts only. Private Sunday notes and unpaid commitments are not included.',
    { size: 8, color: rgb(0.4, 0.4, 0.4) },
  );
  y -= 10;

  // Column headers
  ensureSpace(20);
  const colDate = margin;
  const colKind = margin + 70;
  const colLabel = margin + 150;
  const colAmount = margin + contentWidth - 100;
  page.drawText('Date', {
    x: colDate,
    y: y - 9,
    size: 9,
    font: fontBold,
  });
  page.drawText('Type', {
    x: colKind,
    y: y - 9,
    size: 9,
    font: fontBold,
  });
  page.drawText('Description', {
    x: colLabel,
    y: y - 9,
    size: 9,
    font: fontBold,
  });
  page.drawText('Amount', {
    x: colAmount,
    y: y - 9,
    size: 9,
    font: fontBold,
  });
  y -= 14;
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + contentWidth, y },
    thickness: 0.5,
    color: rgb(0.7, 0.7, 0.7),
  });
  y -= 10;

  if (snapshot.lines.length === 0) {
    ensureSpace(16);
    drawText('No official gifts in this period.', {
      size: 10,
      color: rgb(0.35, 0.35, 0.35),
    });
  } else {
    for (const line of snapshot.lines) {
      ensureSpace(16);
      page.drawText(pdfSafe(line.date), {
        x: colDate,
        y: y - 9,
        size: 9,
        font,
      });
      page.drawText(pdfSafe(line.kind.replace('_', ' ')), {
        x: colKind,
        y: y - 9,
        size: 9,
        font,
      });
      const label =
        line.label.length > 36 ? `${line.label.slice(0, 33)}...` : line.label;
      page.drawText(pdfSafe(label), {
        x: colLabel,
        y: y - 9,
        size: 9,
        font,
        maxWidth: colAmount - colLabel - 8,
      });
      page.drawText(pdfSafe(formatMajor(line.amountMinor, line.currency)), {
        x: colAmount,
        y: y - 9,
        size: 9,
        font,
      });
      y -= 14;
    }
  }

  y -= 12;
  ensureSpace(24 + snapshot.totals.length * 14);
  drawText('Totals by currency', { size: 11, bold: true });
  if (snapshot.totals.length === 0) {
    drawText('—', { size: 10 });
  } else {
    for (const total of snapshot.totals) {
      drawText(
        `${total.currency}: ${formatMajor(total.totalMinor, total.currency)} (${total.count} gift${total.count === 1 ? '' : 's'})`,
        { size: 10 },
      );
    }
  }

  y -= 16;
  ensureSpace(24);
  drawText(
    'This statement is for the member named above. It is not a tax certificate unless your church separately confirms.',
    { size: 8, color: rgb(0.45, 0.45, 0.45) },
  );

  return doc.save();
}
