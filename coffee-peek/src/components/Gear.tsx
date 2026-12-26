/** Rendered by scripts/coffee-3d; the width and height of each trimmed file. */
const gear = {
  bean: [520, 389], 'bean-side': [428, 520], cup: [348, 520], v60: [520, 450], aeropress: [303, 520], chemex: [315, 520], cezve: [510, 341],
  moka: [383, 520], bag: [344, 520], portafilter: [520, 256], library: [501, 520], cappuccino: [520, 380],
} as const;

export type GearName = keyof typeof gear;

/** One of the 3D coffee things that stand around the site's headings. Decoration only; CSS sets its size. */
export default function Gear({ name, className, lazy = true }: { name: GearName; className?: string; lazy?: boolean }) {
  const [width, height] = gear[name];
  return <img src={`/images/call/3d/${name}.webp`} alt="" className={className} width={width} height={height} loading={lazy ? 'lazy' : undefined} decoding="async" draggable={false} />;
}
