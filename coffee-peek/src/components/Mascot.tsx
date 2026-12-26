import React from 'react';

export const MASCOT_SRC = {
  happy: '/maskot-emotion/maskot-happy.webp',
  astonishment: '/maskot-emotion/maskot-astonishment.webp',
  dance: '/maskot-emotion/maskot-dance.webp',
  book: '/maskot-props/maskot-with-book.webp',
  laptop: '/maskot-props/maskot-with-laptop.webp',
  search: '/maskot-props/maskot-with-magnifying-glass.webp',
  bean: '/maskot-props/maskot-with-bean.webp',
  cup: '/maskot-props/maskot-wthi-cup.webp',
  dessert: '/maskot-props/maskot-with-dessert.webp',
} as const;

export type MascotPose = keyof typeof MASCOT_SRC;

interface MascotProps {
  pose: MascotPose;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
  eager?: boolean;
}

const Mascot: React.FC<MascotProps> = ({
  pose,
  size = 160,
  className,
  style,
  alt = '',
  eager = false,
}) => (
  <img
    src={MASCOT_SRC[pose]}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    loading={eager ? 'eager' : 'lazy'}
    fetchPriority={eager ? 'high' : undefined}
    decoding="async"
    className={className}
    style={{
      width: size,
      height: size,
      objectFit: 'contain',
      display: 'block',
      pointerEvents: 'none',
      userSelect: 'none',
      ...style,
    }}
  />
);

export default Mascot;
