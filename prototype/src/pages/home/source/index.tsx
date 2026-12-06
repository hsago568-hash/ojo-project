import React, { useState, useRef } from 'react';
import { initPage } from '@/core/page-entry';
import { RetroTvPlayer, PatternType, PATTERNS } from '@/components';
import { Headphones, Cloud, UploadCloud, Loader2 } from 'lucide-react';

export const layoutContract = { 
  kind: 'custom', 
  reason: 'Split-screen immersive creation form and 3D player' 
};

export default function HomePage() {
  const [name, setName] = useState('');
  const [youtube, setYoutube] = useState('');
  const [message, setMessage] = useState('');
  const [duration, setDuration] = useState('15s');
  const [expiry, setExpiry] = useState('2 days');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [generatedPattern, setGeneratedPattern] = useState<PatternType | null>(null);
  const [tvState, setTvState] = useState<'off' | 'preview' | 'playing'>('off');

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setMediaFile(file);
    if (file && file.type.startsWith('image/')) {
      setMediaPreview(URL.createObjectURL(file));
      setMediaType('image');
    } else if (file && file.type.startsWith('video/')) {
      setMediaPreview(URL.createObjectURL(file));
      setMediaType('video');
    } else {
      setMediaPreview(null);
      setMediaType(null);
    }
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating || generated) return;

    setIsGenerating(true);
    setTvState('playing');

    setTimeout(() => {
      setIsGenerating(false);
      setGenerated(true);
      const randomPattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
      setGeneratedPattern(randomPattern);
    }, 1500);
  };

  return (
    <div 
      className="min-h-screen flex flex-col bg-[var(--background-app)] text-[var(--text-primary)] font-[family-name:var(--font-family-body)]" 
      style={{ 
        paddingTop: 'var(--safe-area-inset-top, 0px)', 
        paddingBottom: 'var(--safe-area-inset-bottom, 0px)', 
        paddingLeft: 'var(--safe-area-inset-left, 0px)', 
        paddingRight: 'var(--safe-area-inset-right, 0px)' 
      }}
    >
      <nav className="flex items-center justify-between px-6 md:px-12 h-[var(--nav-height)] border-b border-[var(--border-subtle)] shrink-0">
        <div 
          className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity" 
          onClick={() => window.App?.transitionTo('home')}
        >
          <span className="font-bold text-xl tracking-tight">morrooo / mimi disk</span>
          <Headphones size={20} strokeWidth={2} />
        </div>
        
        <div className="hidden md:flex">
          <Cloud size={24} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
        </div>
        
        <div>
          <span className="font-[family-name:var(--font-family-slogan)] italic text-[length:var(--font-size-slogan)] text-[var(--text-secondary)]">
            Short memories, Long-lasting feeling
          </span>
        </div>
      </nav>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24 max-w-[var(--content-max-width)] mx-auto w-full px-6 lg:px-12 py-12 lg:py-20">
        {/* Left Column: Form */}
        <div className="flex flex-col">
          <header className="mb-12">
            <h1 className="font-[family-name:var(--font-family-display)] text-[length:var(--font-size-display)] leading-[var(--line-height-display)] tracking-[var(--letter-spacing-display)] mb-4">
              Put A Memory ON.
            </h1>
            <h2 className="text-[length:var(--font-size-h2)] font-[family-name:var(--font-family-h2)] leading-[var(--line-height-h2)] tracking-[var(--letter-spacing-h2)] text-[var(--text-secondary)]">
              A memory, made yours.
            </h2>
          </header>

          <form onSubmit={handleGenerate} className="flex flex-col flex-1">
            <div className="mb-6">
              <input 
                type="text" 
                placeholder="Memory name..." 
                required
                className="w-full bg-transparent border-b border-[var(--border-subtle)] py-3 px-2 focus:outline-none focus:border-[var(--border-focus)] transition-all duration-200 transform focus:scale-[1.01] placeholder:text-[var(--text-secondary)]"
                value={name}
                onChange={e => setName(e.target.value)}
                disabled={isGenerating || generated}
              />
            </div>

            <div className="mb-6">
              <input 
                type="text" 
                readOnly 
                value="pattern: randomized ✦" 
                className="w-full bg-transparent border-b border-[var(--border-subtle)] py-3 px-2 text-[var(--text-secondary)] italic outline-none cursor-default font-[family-name:var(--font-family-slogan)]"
              />
            </div>

            <div 
              className="mb-6 border border-dashed border-[var(--border-subtle)] rounded-[var(--radius-base)] p-8 flex flex-col items-center justify-center text-[var(--text-secondary)] hover:border-[var(--border-focus)] hover:text-[var(--text-primary)] hover:bg-black/5 transition-all duration-200 cursor-pointer group"
              onClick={() => mediaInputRef.current?.click()}
            >
              <input
                ref={mediaInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={handleMediaChange}
              />
              {mediaFile ? (
                <>
                  {mediaPreview ? (
                    <img src={mediaPreview} alt="preview" className="w-16 h-16 object-cover rounded mb-3" />
                  ) : (
                    <UploadCloud size={32} strokeWidth={1.5} className="mb-3" />
                  )}
                  <span className="text-sm font-medium text-[var(--text-primary)]">{mediaFile.name}</span>
                  <span className="text-xs mt-1 opacity-70">{mediaFile.type || 'file'}</span>
                </>
              ) : (
                <>
                  <UploadCloud size={32} strokeWidth={1.5} className="mb-3 group-hover:-translate-y-1 transition-transform duration-200" />
                  <span className="text-sm font-medium">Drag & drop photo / video here</span>
                  <span className="text-xs mt-1 opacity-70">or click to browse files</span>
                </>
              )}
            </div>

            <div className="mb-6">
              <input 
                type="url" 
                placeholder="YouTube link (optional)..." 
                className="w-full bg-transparent border-b border-[var(--border-subtle)] py-3 px-2 focus:outline-none focus:border-[var(--border-focus)] transition-all duration-200 transform focus:scale-[1.01] placeholder:text-[var(--text-secondary)]"
                value={youtube}
                onChange={e => setYoutube(e.target.value)}
                disabled={isGenerating || generated}
              />
            </div>

            <div className="mb-8">
              <textarea 
                placeholder="Leave a message..." 
                rows={3}
                className="w-full bg-transparent border-b border-[var(--border-subtle)] py-3 px-2 focus:outline-none focus:border-[var(--border-focus)] transition-all duration-200 transform focus:scale-[1.01] placeholder:text-[var(--text-secondary)] resize-none"
                value={message}
                onChange={e => setMessage(e.target.value)}
                disabled={isGenerating || generated}
              />
            </div>

            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-sm font-medium text-[var(--text-secondary)]">Duration</span>
              <div className="flex flex-wrap gap-2">
                {['10s', '15s', '30s'].map(d => (
                  <button
                    key={d}
                    type="button"
                    disabled={isGenerating || generated}
                    onClick={() => setDuration(d)}
                    className={`px-4 py-1.5 rounded-full text-sm transition-colors duration-200 ${
                      duration === d
                        ? 'bg-[var(--button-bg)] text-[var(--button-text)]'
                        : 'border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-focus)]'
                    } disabled:opacity-50`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-sm font-medium text-[var(--text-secondary)]">Expiry</span>
              <div className="flex flex-wrap gap-2">
                {['1 day', '2 days', '3 days'].map(d => (
                  <button
                    key={d}
                    type="button"
                    disabled={isGenerating || generated}
                    onClick={() => setExpiry(d)}
                    className={`px-4 py-1.5 rounded-full text-sm transition-colors duration-200 ${
                      expiry === d
                        ? 'bg-[var(--button-bg)] text-[var(--button-text)]'
                        : 'border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-focus)]'
                    } disabled:opacity-50`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto">
              <button
                type="submit"
                disabled={isGenerating || generated || !name.trim()}
                className={`w-full py-4 rounded-[var(--radius-lg)] font-medium text-lg flex items-center justify-center transition-all duration-300 ${
                  generated 
                    ? 'bg-[var(--button-bg)] text-[var(--button-text)] opacity-90' 
                    : 'bg-[var(--button-bg)] text-[var(--button-text)]'
                } ${
                  !isGenerating && !generated && name.trim() ? 'hover:-translate-y-1 hover:shadow-lg hover:shadow-black/20' : ''
                } disabled:opacity-70 disabled:cursor-not-allowed`}
              >
                {isGenerating ? (
                  <span className="flex items-center gap-2">
                    <Loader2 size={20} className="animate-spin" />
                    loading...
                  </span>
                ) : generated ? (
                  'disk ready! ✦'
                ) : (
                  'Make disk ✦'
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: 3D Player */}
        <div className="relative w-full h-full min-h-[400px]">
          <div className="lg:sticky lg:top-32 flex items-center justify-center w-full h-full lg:h-auto">
            <RetroTvPlayer 
              isGenerating={isGenerating}
              pattern={generatedPattern}
              tvState={tvState}
              diskState="out"
              mediaPreview={mediaPreview}
              mediaType={mediaType}
            />
          </div>
        </div>
      </main>

      <footer className="mt-auto py-8 text-center text-sm text-[var(--text-secondary)] border-t border-[var(--border-subtle)] shrink-0">
        © 2024 morrooo / mimi
      </footer>
    </div>
  );
}

initPage(HomePage);