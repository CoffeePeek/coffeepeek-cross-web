import { encode } from 'uqr';
import type { LoyaltyProgram } from '../api/loyalty';
import { describeBenefit } from './loyaltyProgram';

export const posterFormats = {
  A4: { label: 'A4', hint: 'на стену', width: 210, height: 297 },
  A5: { label: 'A5', hint: 'к кассе', width: 148, height: 210 },
  A6: { label: 'A6', hint: 'карточка на стойку', width: 105, height: 148 },
} as const;
export type PosterFormat = keyof typeof posterFormats;
export type Poster = { url: string; shopName: string; benefit: string | null };

const DOTS_PER_MM = 300 / 25.4;
const FONT = 'Manrope, Arial, sans-serif';
/** Scanners need this many empty modules around the code. */
const QUIET_ZONE = 4;

/** Only what a guest really gets after scanning the paper: rules in force now, with stamps from the printed QR allowed. */
export function posterBenefit(program: LoyaltyProgram | null): string | null {
  const rule = program?.status === 'Active' ? program.publishedRule : null;
  if (!rule?.printedQrStamps) return null;
  return describeBenefit({ benefitKind: rule.benefitKind, everyNth: rule.threshold + 1, discountPercent: rule.discountPercent ?? 0 });
}

export function posterPixels(format: PosterFormat) {
  const { width, height } = posterFormats[format];
  return { width: Math.round(width * DOTS_PER_MM), height: Math.round(height * DOTS_PER_MM) };
}

/** Draws the sheet at 300 dots per inch. The same picture is previewed, printed and saved. */
export async function drawPoster(poster: Poster, format: PosterFormat): Promise<Blob> {
  const { width, height } = posterPixels(format);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Браузер не смог подготовить лист. Откройте страницу в другом браузере.');
  const words = `${poster.shopName}${poster.benefit ?? ''}Отсканируйте и отметьте кофе CoffeePeek`;
  // Without the web font the sheet is drawn with a system one.
  await Promise.all([500, 800].map((weight) => document.fonts.load(`${weight} 40px Manrope`, words).catch(() => [])));
  const logo = await loadImage('/logo/logo.png');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  const unit = width / 100;
  const write = (text: string, center: number, size: number, options: { weight?: number; lines?: number; color?: string } = {}) => {
    const { weight = 800, lines = 1, color = '#1c1917' } = options;
    writeCentered(context, text, { x: width / 2, y: center, maxWidth: unit * 84, size, weight, lines, color });
  };

  write(poster.shopName, unit * 15, unit * 8.5, { lines: 2 });
  drawQr(context, poster.url, (width - unit * 76) / 2, unit * 22.5, unit * 76);
  write('Отсканируйте и отметьте кофе', unit * 100, unit * 5.4);
  if (poster.benefit) {
    context.fillStyle = '#EAB308';
    context.beginPath();
    context.roundRect(unit * 8, unit * 107, unit * 84, unit * 14, unit * 3);
    context.fill();
    writeCentered(context, poster.benefit, {
      x: width / 2, y: unit * 114, maxWidth: unit * 78, size: unit * 5, weight: 800, lines: 1, color: '#1c1917',
    });
    write('Какие напитки участвуют, спросите у бариста', unit * 125, unit * 2.9, { weight: 500, color: '#57534e' });
  }
  const brand = 'в приложении CoffeePeek';
  context.font = `500 ${unit * 3.2}px ${FONT}`;
  const icon = logo ? unit * 7 : 0;
  const left = (width - context.measureText(brand).width - icon) / 2;
  if (logo) context.drawImage(logo, left - unit, unit * 134 - icon / 2, icon, icon);
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillStyle = '#57534e';
  context.fillText(brand, left + icon, unit * 134);

  return new Promise((resolve, reject) => canvas.toBlob((blob) =>
    blob ? resolve(blob) : reject(new Error('Браузер не смог подготовить лист. Попробуйте ещё раз.')), 'image/jpeg', 0.92));
}

function drawQr(context: CanvasRenderingContext2D, url: string, x: number, y: number, side: number) {
  const { data, size } = encode(url, { ecc: 'M', boostEcc: true, border: QUIET_ZONE });
  // Whole pixels keep the edges sharp for cheap printers and old cameras.
  const module = Math.floor(side / size);
  const start = (side - module * size) / 2;
  context.fillStyle = '#000000';
  data.forEach((row, rowIndex) => row.forEach((dark, column) => {
    if (dark) context.fillRect(Math.round(x + start) + column * module, Math.round(y + start) + rowIndex * module, module, module);
  }));
}

type Line = { x: number; y: number; maxWidth: number; size: number; weight: number; lines: number; color: string };

/** Keeps the text whole: a long café name wraps and then shrinks instead of being cut. */
function writeCentered(context: CanvasRenderingContext2D, text: string, { x, y, maxWidth, size, weight, lines, color }: Line) {
  let fontSize = size;
  let wrapped: string[];
  do {
    context.font = `${weight} ${fontSize}px ${FONT}`;
    wrapped = wrap(context, text, maxWidth);
    if (wrapped.length <= lines && wrapped.every((line) => context.measureText(line).width <= maxWidth)) break;
    fontSize *= 0.93;
  } while (fontSize > size / 5);
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  wrapped.forEach((line, index) => context.fillText(line, x, y + (index - (wrapped.length - 1) / 2) * fontSize * 1.2, maxWidth));
}

function wrap(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && context.measureText(joined).width <= maxWidth) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

/** The sheet is still useful without the logo, so a failed download is not an error. */
function loadImage(source: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}
