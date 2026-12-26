import React from 'react';
import WobbleRing from './WobbleRing';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  isLoading?: boolean;
}

const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  isLoading, 
  className = '', 
  ...props 
}) => {
  const baseStyles = "min-h-12 py-2.5 px-6 rounded-full text-headline lowercase transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2";
  
  const variants = {
    primary: 'bg-accent text-on-accent hover:bg-accent-pressed',
    secondary: 'bg-surface text-text hover:bg-border border-border',
    ghost: 'bg-transparent text-text-secondary hover:text-text'
  };

  return (
    <button 
      type={props.type || 'button'}
      className={`${baseStyles} ${variants[variant]} ${className} relative`}
      disabled={isLoading || props.disabled}
      {...props}
    >
      <span className={`flex items-center gap-2 ${isLoading ? 'opacity-0' : ''}`}>
        {children}
      </span>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
        <WobbleRing size={20} color="currentColor" />
        </div>
      )}
    </button>
  );
};

export default Button;
