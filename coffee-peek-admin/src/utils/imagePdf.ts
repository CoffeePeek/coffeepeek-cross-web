const POINTS_PER_MM = 72 / 25.4;

/** A one-page PDF filled by a JPEG. The poster is one picture, so this needs no PDF library or embedded fonts. */
export function imagePdf(
  jpeg: Uint8Array<ArrayBuffer>, pixels: { width: number; height: number }, page: { width: number; height: number }
): Blob {
  const text = new TextEncoder();
  const [width, height] = [page.width, page.height].map((side) => (side * POINTS_PER_MM).toFixed(2));
  const drawing = `q ${width} 0 0 ${height} 0 0 cm /Poster Do Q`;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (value: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof value === 'string' ? text.encode(value) : value;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (...body: Array<string | Uint8Array<ArrayBuffer>>) => {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
  };

  add('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Poster 4 0 R >> >> /Contents 5 0 R >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${pixels.width} /Height ${pixels.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg, '\nendstream');
  object(`<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`);
  const start = length;
  // Every entry of this table must take exactly 20 bytes.
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
