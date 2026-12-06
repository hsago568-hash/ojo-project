import React, { useState, useEffect } from 'react';
import { initPage } from '@/core/page-entry';
import { RetroTvPlayer, PatternType } from '@/components';

export const layoutContract = { 
  kind: 'custom', 
  reason: 'Standalone immersive sharing page focused completely on the 3D player interaction.' 
};

export default function ReceivedPage() {
  const [mounted, setMounted] = useState(false);
  const [diskState, setDiskState] = useState<'out' | 'inserting' | 'inserted'>('out');
  const [tvState, setTvState] = useState<'off' | 'preview' | 'playing'>('off');

  // URL extraction for realistic demo behavior
  const [memoryData, setMemoryData] = useState({
    pattern: 'diamond' as PatternType,
    songTitle: 'Lover',
    artist: 'Taylor Swift',
    from: 'Alice',
    to: 'Bob',
    message: 'Happy Anniversary!',
  });

  useEffect(() => {
    // Parse URL params for a touch of realism in the prototype
    const params = new URLSearchParams(window.location.search);
    const fromParam = params.get('from');
    const toParam = params.get('to');
    const songParam = params.get('song');
    const artistParam = params.get('artist');
    const messageParam = params.get('message');
    const patternParam = params.get('pattern') as PatternType;
    
    if (fromParam) setMemoryData(prev => ({ ...prev, from: fromParam }));
    if (toParam) setMemoryData(prev => ({ ...prev, to: toParam }));
    if (songParam) setMemoryData(prev => ({ ...prev, songTitle: songParam }));
    if (artistParam) setMemoryData(prev => ({ ...prev, artist: artistParam }));
    if (messageParam) setMemoryData(prev => ({ ...prev, message: messageParam }));
    if (patternParam && ['wave', 'grid', 'dots', 'diagonal', 'concentric', 'zigzag', 'diamond', 'noise'].includes(patternParam)) {
      setMemoryData(prev => ({ ...prev, pattern: patternParam }));
    }

    // Trigger entrance animation
    const timer = setTimeout(() => {
      setMounted(true);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const handlePlayMemory = () => {
    if (diskState === 'out') {
      setDiskState('inserting');
    }
  };

  const handleDiskInserted = () => {
    setDiskState('inserted');
    setTvState('playing');
  };

  const handleMakeOne = (e: React.MouseEvent) => {
    e.preventDefault();
    if (window.App && window.App.transitionTo) {
      window.App.transitionTo('home');
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--background-app)] flex flex-col relative overflow-x-hidden">
      
      {/* Header */}
      <header className="w-full h-[var(--nav-height)] px-6 sm:px-12 flex items-center justify-between shrink-0 pt-[var(--safe-area-inset-top,0px)] relative z-20">
        <div className="flex items-center gap-3">
          <svg className="w-5 h-5 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 11.499V14a2 2 0 002 2h2v-5H4zM20 11.499V14a2 2 0 01-2 2h-2v-5h4z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 11.499a8 8 0 0116 0" />
          </svg>
          <span className="font-utility text-[length:var(--font-size-utility)] font-semibold tracking-wide text-[var(--text-primary)]">mimi disk</span>
        </div>
        
        <div className="hidden sm:flex absolute left-1/2 -translate-x-1/2 items-center justify-center">
          <svg className="w-6 h-6 text-[var(--text-primary)] opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
          </svg>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-12 pb-[var(--safe-area-inset-bottom,0px)] z-10 py-8">
        
        <div 
          className={`w-full max-w-2xl mx-auto flex flex-col items-center transition-all duration-1000 ease-[cubic-bezier(0.4,0,0.2,1)] ${
            mounted ? 'translate-y-0 opacity-100' : 'translate-y-12 opacity-0'
          }`}
        >
          <h1 className="font-display text-[length:var(--font-size-display)] leading-[var(--line-height-display)] tracking-[var(--letter-spacing-display)] text-[var(--text-primary)] mb-10 text-center px-4">
            A memory was sent to you
          </h1>

          <div className="w-full flex flex-col items-center justify-center mb-8 relative z-20">
            {/* Wrapper to handle click manually if users click around the TV area when disk is out */}
            <div 
              className={`relative ${diskState === 'out' ? 'cursor-pointer group' : ''}`}
              onClick={diskState === 'out' ? handlePlayMemory : undefined}
            >
              <RetroTvPlayer 
                pattern={memoryData.pattern}
                diskState={diskState}
                tvState={tvState}
                onDiskInserted={handleDiskInserted}
                className="scale-90 sm:scale-100 origin-bottom transition-transform duration-500 group-hover:scale-[0.98] sm:group-hover:scale-[1.02]"
              />
            </div>
          </div>

          {/* Action Prompt */}
          <div className={`h-16 flex items-center justify-center w-full transition-all duration-500 ${tvState === 'playing' ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100'}`}>
            {diskState === 'out' ? (
              <button 
                onClick={handlePlayMemory}
                className="group flex flex-col items-center gap-2 cursor-pointer transition-transform hover:-translate-y-1 p-2"
                aria-label="Play memory"
              >
                <span className="font-slogan text-[length:var(--font-size-slogan)] italic text-[var(--text-primary)] tracking-[var(--letter-spacing-slogan)]">
                  slide your memory in
                </span>
                <svg className="w-5 h-5 text-[var(--text-primary)] animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            ) : diskState === 'inserting' ? (
              <span className="font-slogan text-[length:var(--font-size-slogan)] italic text-[var(--text-secondary)] opacity-50 transition-opacity">
                loading disk...
              </span>
            ) : null}
          </div>

          {/* Message and Info */}
          <div 
            className={`flex flex-col items-center w-full transition-all duration-1000 ease-out overflow-hidden ${
              tvState === 'playing' ? 'opacity-100 max-h-[800px] mt-4' : 'opacity-0 max-h-0 mt-0'
            }`}
          >
            <div className="text-[var(--text-primary)] font-body text-center max-w-md px-6 mb-8">
              <p className="text-lg font-medium mb-4">To: {memoryData.to}</p>
              <p className="italic text-[var(--text-secondary)] mb-6 leading-relaxed text-xl">"{memoryData.message}"</p>
              <p className="text-sm font-utility text-[var(--text-secondary)]">— From: {memoryData.from}</p>
            </div>
            
            <div className="px-10 py-5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] flex flex-col items-center bg-white/40 shadow-sm backdrop-blur-sm">
              <span className="font-utility text-[10px] tracking-[0.2em] uppercase text-[var(--text-secondary)] mb-3">Playing Track</span>
              <span className="font-body font-medium text-xl text-[var(--text-primary)] mb-1">{memoryData.songTitle}</span>
              <span className="font-body text-sm text-[var(--text-secondary)]">{memoryData.artist}</span>
            </div>
          </div>

        </div>
      </main>

      {/* Footer CTA */}
      <footer className="w-full flex flex-col items-center justify-center py-8 gap-4 z-10 shrink-0 mt-auto">
        <a 
          href="/" 
          onClick={handleMakeOne}
          className="font-utility text-[length:var(--font-size-utility)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors tracking-[var(--letter-spacing-utility)] underline decoration-1 underline-offset-4"
        >
          make one for someone ↗
        </a>
        <span className="font-utility text-xs text-[var(--text-secondary)] opacity-60">
          © {new Date().getFullYear()} mimi disk. All rights reserved.
        </span>
      </footer>

    </div>
  );
}

initPage(ReceivedPage);
