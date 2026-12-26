import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from '@phosphor-icons/react';
import './VideoSlot.css';

interface VideoSlotProps {
  /** Final clip in public/, e.g. "/videos/morning.mp4". Until it exists the mockup is shown. */
  src?: string;
  /** What the clip shows; also names the pause button. */
  label: string;
  /** Shooting note, shown when hovering the mockup label. */
  shot: string;
  /** Moving stand-in for the clip; also stays underneath it as the poster. */
  children: ReactNode;
  className?: string;
}

/** A silent looping clip that loads and plays only on screen, or its mockup while there is no footage. */
export default function VideoSlot({ src, label, shot, children, className = '' }: VideoSlotProps) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const playing = visible && !paused;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (playing) void video.current?.play().catch(() => setPaused(true));
    else video.current?.pause();
  }, [playing, src]);

  return <div ref={root} className={`video-slot ${className}`} data-playing={playing}>
    <div className="video-slot-mock" aria-hidden="true">{children}</div>
    {src && <video ref={video} src={src} muted loop playsInline preload="none" aria-label={label} />}
    {!src && <p className="video-slot-note" title={shot}>Макет</p>}
    <button type="button" className="video-slot-toggle" onClick={() => setPaused(value => !value)}
      aria-label={`${paused ? 'Включить' : 'Остановить'} видео: ${label}`}>
      {paused ? <Play size={14} weight="fill" /> : <Pause size={14} weight="fill" />}
    </button>
  </div>;
}
