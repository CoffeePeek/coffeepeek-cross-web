import React from 'react';

interface ShimmerProps {
  width?: string | number;
  height?: string | number;
  className?: string;
  circle?: boolean;
  style?: React.CSSProperties;
}

const Shimmer: React.FC<ShimmerProps> = ({
  width = '100%',
  height = '1rem',
  className = '',
  circle = false,
  style,
}) => {

  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer ${circle ? 'rounded-full' : 'rounded-badge'} ${className}`}
      style={{
        width,
        height,
        background: 'var(--color-border)',
        flexShrink: 0,
        ...style,
      }}
    />
  );
};

export default Shimmer;
