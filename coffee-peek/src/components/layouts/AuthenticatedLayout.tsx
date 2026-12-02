import React, { useLayoutEffect, useRef } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import Header from '../Header';
import './AuthenticatedLayout.css';

interface AuthenticatedLayoutProps {
  children: React.ReactNode;
}

/**
 * Layout for public entity viewers. Includes Header and proper spacing.
 */
export const AuthenticatedLayout: React.FC<AuthenticatedLayoutProps> = ({ children }) => {
  const { theme } = useTheme();
  const bgClass = theme === 'dark' ? 'bg-[#1A1412]' : 'bg-[#FAFAF9]';
  const layoutRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const layout = layoutRef.current;
    if (!layout) return;
    const header = layout.querySelector('header');

    const updateHeight = () => {
      const topHeight = header?.getBoundingClientRect().height ?? 0;
      layout.style.setProperty('--app-header-height', `${topHeight}px`);
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    [header].forEach(element => {
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={layoutRef} className={`app-layout ${bgClass}`}>
      <Header />
      <div className="app-layout-content">
        {children}
      </div>
    </div>
  );
};
