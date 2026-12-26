import React from 'react';

interface ShopPhotoPlaceholderProps {
  /** Matches Android 18sp default; pass 7 or 24 for compact/hero slots. */
  fontSize?: number;
  className?: string;
  style?: React.CSSProperties;
}

/** Empty-photo fill matching the mobile Compose placeholder. */
const ShopPhotoPlaceholder: React.FC<ShopPhotoPlaceholderProps> = ({
  fontSize = 18,
  className,
  style,
}) => {

  return (
    <div
      className={className}
      aria-hidden
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        background: '#FFFFFF',
        ...style,
      }}
    >
      <span
        style={{
          fontFamily: '"Manrope", sans-serif',
          fontWeight: 800,
          fontSize,
          letterSpacing: '-0.045em',
          lineHeight: 1,
          textAlign: 'center',
          textTransform: 'lowercase',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          maxWidth: '100%',
          color: '#000000',
          userSelect: 'none',
        }}
      >
        COFFEEPEEK
      </span>
    </div>
  );
};

export default ShopPhotoPlaceholder;
