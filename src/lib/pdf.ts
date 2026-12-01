// Sahifa bo'lagini PDF ga aylantirish: brauzer o'zi chizgan ko'rinish (grafiklar, o'zbekcha harflar) rasmga olinadi.
// Kutubxonalar og'ir — faqat tugma bosilganda yuklanadi.

const A4 = { w: 210, h: 297, margin: 10 };
const MIN_FILL = 0.25;

export async function exportElementToPdf(el: HTMLElement, fileName: string): Promise<void> {
  const [{ toPng }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  el.classList.add('pdf-capture');
  try {
    const dataUrl = await toPng(el, {
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
      // mx-auto bilan markazlangan element nusxasiga margin ko'chib, o'ng cheti kesilmasin
      style: { margin: '0' },
      // data-pdf-hide belgili tugma va filtrlar PDF ga tushmaydi
      filter: (node) => !(node instanceof HTMLElement && node.dataset.pdfHide !== undefined),
    });
    const img = await loadImage(dataUrl);
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const width = A4.w - A4.margin * 2;
    const pageH = A4.h - A4.margin * 2;
    const height = (img.height * width) / img.width;
    const slices = pageSlices(height, pageH, blockBottoms(el, width / el.offsetWidth));
    // Uzun sahifa — bir xil rasmni har sahifada yuqoriga surib chizamiz, bo'lak tagini oq bilan yopamiz
    slices.forEach(([start, end], page) => {
      if (page > 0) pdf.addPage();
      pdf.addImage(dataUrl, 'PNG', A4.margin, A4.margin - start, width, height, undefined, 'FAST');
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, A4.w, A4.margin, 'F');
      pdf.rect(0, A4.margin + (end - start), A4.w, A4.h, 'F');
      pdf.setFontSize(8);
      pdf.setTextColor(140);
      pdf.text(`${page + 1}`, A4.w - A4.margin, A4.h - 4, { align: 'right' });
    });
    pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
  } finally {
    el.classList.remove('pdf-capture');
  }
}

/** data-pdf-block belgili elementlarning pastki chegarasi (mm, el tepasidan) — sahifa shu joylarda bo'linadi */
function blockBottoms(el: HTMLElement, mmPerPx: number): number[] {
  const top = el.getBoundingClientRect().top;
  return Array.from(el.querySelectorAll<HTMLElement>('[data-pdf-block]'))
    .map((b) => (b.getBoundingClientRect().bottom - top) * mmPerPx)
    .sort((a, b) => a - b);
}

/**
 * Sahifalarga bo'lish: har sahifa sig'adigan eng oxirgi blok chegarasida tugaydi (qator o'rtadan kesilmaydi).
 * Mos chegara bo'lmasa (bloksiz yoki blok sahifadan katta) — to'liq sahifa balandligida kesiladi.
 */
export function pageSlices(height: number, pageH: number, breaks: number[]): Array<[number, number]> {
  const slices: Array<[number, number]> = [];
  for (let start = 0; start < height - 0.5;) {
    const limit = start + pageH;
    if (limit >= height) { slices.push([start, height]); break; }
    // Sahifa juda bo'sh qolmasin: chegara kamida chorak sahifadan keyin bo'lsin
    const fit = breaks.filter((b) => b >= start + pageH * MIN_FILL && b <= limit);
    const end = fit.length ? fit[fit.length - 1]! : limit;
    slices.push([start, end]);
    start = end;
  }
  return slices;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('PDF uchun rasm tayyorlab bo\'lmadi'));
    img.src = src;
  });
}
