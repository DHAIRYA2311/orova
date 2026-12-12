export type PrintPageFormat = 'a4' | 'thermal-80' | 'thermal-4x6';

interface PrintOptions {
  title: string;
  format?: PrintPageFormat;
}

export function printDocumentElement(element: HTMLElement | null, options: PrintOptions) {
  if (!element || typeof window === 'undefined') return;

  const format = options.format || 'a4';
  const pageRule =
    format === 'thermal-80'
      ? '@page { size: 80mm auto; margin: 3mm; }'
      : format === 'thermal-4x6'
      ? '@page { size: 101.6mm 152.4mm; margin: 4mm; }'
      : '@page { size: A4 portrait; margin: 10mm; }';

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  // Gather active stylesheets and inline style blocks so Tailwind classes render identically
  const headAssets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => node.outerHTML)
    .join('\n');

  const safeTitle = options.title.replace(/[<>]/g, '');

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    ${headAssets}
    <style>
      ${pageRule}
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #FFFFFF !important;
        color: #292929 !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .orova-print-surface {
        box-shadow: none !important;
        border-radius: 0 !important;
        max-width: 100% !important;
        width: 100% !important;
        margin: 0 auto !important;
      }
      table {
        page-break-inside: auto;
      }
      thead {
        display: table-header-group;
      }
      tr, .print-avoid-break {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .no-print {
        display: none !important;
      }
    </style>
  </head>
  <body>
    <div class="orova-print-surface">
      ${element.outerHTML}
    </div>
  </body>
</html>`);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  // Allow stylesheets & logo images to resolve before invoking native print / Save as PDF dialog
  const imgs = Array.from(doc.images || []);
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 250);
  } else {
    let settled = 0;
    const done = () => {
      settled++;
      if (settled >= imgs.length) {
        setTimeout(triggerPrint, 180);
      }
    };
    imgs.forEach((img) => {
      if (img.complete) {
        done();
      } else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
    });
    // Fallback timeout
    setTimeout(triggerPrint, 1200);
  }
}

export function exportTableToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTableToExcel(
  filename: string,
  sheetTitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  metadataLines: string[] = []
) {
  const esc = (v: string | number) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const metaHtml = metadataLines
    .map(
      (line) =>
        `<tr><td colspan="${headers.length}" style="font-size:11px;color:#555;padding:3px 6px;">${esc(line)}</td></tr>`
    )
    .join('');

  const headerHtml = headers
    .map(
      (h) =>
        `<th style="background:#541B2B;color:#FFFFFF;font-weight:bold;padding:8px 10px;border:1px solid #3d121f;text-align:left;font-size:12px;">${esc(h)}</th>`
    )
    .join('');

  const bodyHtml = rows
    .map((r, idx) => {
      const bg = idx % 2 === 1 ? '#F5EFE5' : '#FFFFFF';
      const cells = r
        .map(
          (cell) =>
            `<td style="background:${bg};color:#292929;padding:6px 10px;border:1px solid #E5DDD0;font-size:11px;">${esc(cell)}</td>`
        )
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1" cellspacing="0" cellpadding="0">
    <tr><td colspan="${headers.length}" style="font-size:16px;font-weight:bold;color:#541B2B;padding:8px 6px;background:#F5EFE5;">OROVA — ${esc(sheetTitle)}</td></tr>
    ${metaHtml}
    <tr>${headerHtml}</tr>
    ${bodyHtml}
  </table>
</body>
</html>`;

  const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
