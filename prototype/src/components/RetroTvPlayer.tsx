import React, { useEffect, useState } from 'react';

export type PatternType = 'wave' | 'grid' | 'dots' | 'diagonal' | 'concentric' | 'zigzag' | 'diamond' | 'noise';

export const PATTERNS: PatternType[] = ['wave', 'grid', 'dots', 'diagonal', 'concentric', 'zigzag', 'diamond', 'noise'];

export interface RetroTvPlayerProps {
  isGenerating?: boolean;
  pattern?: PatternType | null;
  diskState?: 'out' | 'inserting' | 'inserted';
  tvState?: 'off' | 'preview' | 'playing';
  className?: string;
  onDiskInserted?: () => void;
  mediaPreview?: string | null;
  mediaType?: 'image' | 'video' | null;
}

const PatternDisplay = ({ pattern }: { pattern?: PatternType | null }) => {
  if (!pattern) return null;
  
  const color = 'var(--background-app)';
  
  switch(pattern) {
    case 'wave':
      return <div className="w-full h-full opacity-70" style={{ backgroundImage: `radial-gradient(circle at 50% 50%, transparent 0%, transparent 100%), repeating-radial-gradient(circle at 50% 100%, ${color} 0, ${color} 4px, transparent 4px, transparent 12px)` }} />;
    case 'grid':
      return <div className="w-full h-full opacity-50" style={{ backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`, backgroundSize: '16px 16px' }} />;
    case 'dots':
      return <div className="w-full h-full opacity-60" style={{ backgroundImage: `radial-gradient(${color} 2px, transparent 2px)`, backgroundSize: '16px 16px' }} />;
    case 'diagonal':
      return <div className="w-full h-full opacity-50" style={{ backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 2px, transparent 2px, transparent 10px)` }} />;
    case 'concentric':
      return <div className="w-full h-full opacity-60" style={{ backgroundImage: `repeating-radial-gradient(circle at 50% 50%, transparent 0, transparent 8px, ${color} 8px, ${color} 10px)` }} />;
    case 'zigzag':
      return <div className="w-full h-full opacity-50" style={{ backgroundImage: `linear-gradient(135deg, ${color} 25%, transparent 25%), linear-gradient(225deg, ${color} 25%, transparent 25%), linear-gradient(45deg, ${color} 25%, transparent 25%), linear-gradient(315deg, ${color} 25%, transparent 25%)`, backgroundSize: '20px 20px', backgroundPosition: '10px 0, 10px 0, 0 0, 0 0' }} />;
    case 'diamond':
      return <div className="w-full h-full opacity-50" style={{ backgroundImage: `linear-gradient(135deg, ${color} 25%, transparent 25%), linear-gradient(225deg, ${color} 25%, transparent 25%), linear-gradient(45deg, ${color} 25%, transparent 25%), linear-gradient(315deg, ${color} 25%, transparent 25%)`, backgroundSize: '20px 20px' }} />;
    case 'noise':
      return (
        <svg className="w-full h-full opacity-40 mix-blend-screen text-[var(--background-app)] fill-current" xmlns="http://www.w3.org/2000/svg">
          <filter id="noiseFilter">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/>
          </filter>
          <rect width="100%" height="100%" filter="url(#noiseFilter)"/>
        </svg>
      );
    default:
      return null;
  }
}

export function RetroTvPlayer({ 
  isGenerating = false, 
  pattern = null, 
  diskState = 'out', 
  tvState = 'off',
  className = '',
  onDiskInserted,
  mediaPreview = null,
  mediaType = null
}: RetroTvPlayerProps) {
  const [displayPattern, setDisplayPattern] = useState<PatternType | null>(pattern);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    let interval: number;
    if (isGenerating) {
      interval = window.setInterval(() => {
        setDisplayPattern(PATTERNS[Math.floor(Math.random() * PATTERNS.length)]);
      }, 100);
    } else {
      setDisplayPattern(pattern);
    }
    return () => clearInterval(interval);
  }, [isGenerating, pattern]);

  useEffect(() => {
    if (diskState === 'inserting') {
      const timer = setTimeout(() => {
        onDiskInserted?.();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [diskState, onDiskInserted]);

  const tvTransform = isHovered ? 'rotateY(0deg) rotateX(0deg)' : 'rotateY(-8deg) rotateX(4deg)';

  return (
    <div 
      className={`relative flex flex-col items-center w-full max-w-[400px] aspect-square mx-auto ${className}`}
      style={{ perspective: '1500px' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 3D Container for TV */}
      <div 
        className="relative w-full h-[85%] transition-transform duration-700 ease-out"
        style={{ transformStyle: 'preserve-3d', transform: tvTransform }}
      >
        {/* TV Body (Front) */}
        <div 
          className="absolute inset-0 bg-[var(--tv-body)] rounded-[var(--radius-tv)] shadow-2xl flex flex-col items-center justify-center p-4 sm:p-8"
          style={{ transform: 'translateZ(20px)', boxShadow: 'inset 0 -10px 30px rgba(0,0,0,0.15), 0 30px 50px rgba(44,24,16,0.2)' }}
        >
          {/* TV Screen Bezel (Recessed) */}
          <div 
            className="relative w-full h-[75%] bg-[#0a0a0a] rounded-[var(--radius-screen)] overflow-hidden flex items-center justify-center p-2 sm:p-4"
            style={{ boxShadow: 'inset 0 8px 20px rgba(0,0,0,0.9), 0 2px 1px rgba(255,255,255,0.6)' }}
          >
            {/* TV Screen Actual Glass */}
            <div 
              className="relative w-full h-full bg-[var(--tv-screen)] rounded-xl overflow-hidden flex items-center justify-center"
              style={{ boxShadow: 'inset 0 0 20px rgba(0,0,0,0.8)' }}
            >
              {/* Screen Glare */}
              <div className="absolute inset-0 bg-gradient-to-br from-white/15 via-white/5 to-transparent pointer-events-none z-20 mix-blend-screen rounded-xl" />
              
              {/* CRT Scanlines & Shadow Mask */}
              <div 
                className="absolute inset-0 z-10 pointer-events-none opacity-30 mix-blend-overlay"
                style={{
                  backgroundImage: 'linear-gradient(rgba(18,16,16,0) 50%, rgba(0,0,0,0.25) 50%), linear-gradient(90deg, rgba(255,0,0,0.06), rgba(0,255,0,0.02), rgba(0,0,255,0.06))',
                  backgroundSize: '100% 4px, 3px 100%'
                }} 
              />
              
              {/* Screen Content */}
              {tvState !== 'off' && (
                <div className={`absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${isGenerating ? 'opacity-90' : 'opacity-100'}`}>
                  {mediaType === 'video' && mediaPreview ? (
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      src={mediaPreview}
                      className="w-full h-full object-cover absolute inset-0"
                      style={{ filter: 'sepia(0.5) contrast(1.3) brightness(0.85) saturate(0.8)' }}
                    />
                  ) : (
                    <PatternDisplay pattern={displayPattern} />
                  )}
                </div>
              )}

              {/* Off State Dim */}
              {tvState === 'off' && (
                <div className="absolute inset-0 bg-black/40 z-0" />
              )}
            </div>
          </div>

          {/* Disk Slot */}
          <div 
            className="absolute bottom-6 sm:bottom-8 left-1/2 -translate-x-1/2 w-1/2 h-3 bg-black/90 rounded-full flex items-center justify-center"
            style={{ boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.8), 0 1px 1px rgba(255,255,255,0.4)' }}
          >
            <div className="w-[95%] h-1 bg-black/95 rounded-full" />
          </div>
        </div>
        
        {/* TV Top edge for 3D */}
        <div 
          className="absolute top-0 left-0 right-0 h-16 bg-[var(--tv-body)] brightness-110 rounded-t-[var(--radius-tv)] origin-top"
          style={{ transform: 'rotateX(90deg) translateZ(-20px)' }}
        />
        
        {/* TV Right edge for 3D */}
        <div 
          className="absolute top-0 bottom-0 right-0 w-16 bg-[var(--tv-body)] brightness-90 rounded-r-[var(--radius-tv)] origin-right"
          style={{ transform: 'rotateY(90deg) translateZ(-20px)' }}
        />
      </div>

      {/* Physical Disk */}
      <div 
        className={`absolute w-24 h-24 sm:w-32 sm:h-32 bg-[var(--background-app)] rounded-lg border-2 border-[var(--border-subtle)] flex flex-col p-2 transition-all duration-1000 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-transform ${
          diskState === 'out' 
            ? 'bottom-[-10%] right-[-5%] rotate-[15deg] scale-100 opacity-100 hover:rotate-[10deg] hover:-translate-y-2' 
            : diskState === 'inserting'
              ? 'bottom-[20%] right-1/2 translate-x-1/2 -rotate-90 scale-50 opacity-100'
              : 'bottom-[20%] right-1/2 translate-x-1/2 -rotate-90 scale-0 opacity-0'
        }`}
        style={{ 
          zIndex: diskState === 'out' ? 30 : 10,
          boxShadow: '0 10px 20px rgba(44,24,16,0.15)'
        }}
      >
        <div className="w-full h-3/5 rounded bg-[var(--tv-screen)] overflow-hidden border border-[var(--border-subtle)] relative">
          <PatternDisplay pattern={pattern} />
          {mediaType === 'video' && mediaPreview && <video autoPlay loop muted playsInline src={mediaPreview} className="absolute inset-0 w-full h-full object-cover" />}
          {mediaType === 'image' && mediaPreview && <img src={mediaPreview} alt="memory preview" className="absolute inset-0 w-full h-full object-cover" />}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[var(--background-app)] shadow-inner" />
        </div>
        <div className="w-full h-2/5 flex items-center justify-center">
          <span className="font-display text-[10px] sm:text-xs tracking-[0.2em] text-[var(--text-primary)] uppercase">
            {pattern ? pattern : 'Memory'}
          </span>
        </div>
      </div>
    </div>
  );
}
