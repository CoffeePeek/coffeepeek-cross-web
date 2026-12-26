import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeClasses } from '../utils/theme';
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
  const { theme } = useTheme();
  const themeClasses = getThemeClasses(theme);
  const baseStyles = "py-2.5 px-5 rounded-full font-semibold lowercase transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB308]/50 focus-visible:ring-offset-2";
  
  const variants = {
    primary: `${themeClasses.primary.bg} ${themeClasses.text.inverse} ${themeClasses.primary.bgHover}`,
    secondary: themeClasses.button.secondary,
    ghost: themeClasses.button.ghost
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
