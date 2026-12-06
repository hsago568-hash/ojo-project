import React, { useLayoutEffect, useRef, useState } from 'react';

type Props = {
  navigation?: React.ReactNode;
  navigationMode?: 'flow' | 'sticky' | 'fixed';
  entry?: React.ReactNode;
  children: React.ReactNode;
  /** Project content spacing, not narrative section spacing. */
  entryGap?: number;
  contentGap?: number;
  bottomGap?: number;
  className?: string;
};

/** Owns vertical navigation clearance once. Navigation itself must be in flow. */
export function InternalPageLayout({ navigation, navigationMode = 'flow', entry, children,
  entryGap = 24, contentGap = 24, bottomGap = 32, className }: Props) {
  const nav = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element) return;
    const measure = () => setHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [navigation]);
  return <div className={className} data-layout="internal" style={{ '--layout-nav-height': `${height}px` } as React.CSSProperties}>
    {navigation && <div ref={nav} style={{ position: navigationMode === 'flow' ? 'relative' : navigationMode,
      top: 0, left: 0, right: 0, zIndex: 20 }}>{navigation}</div>}
    {navigation && navigationMode === 'fixed' && <div aria-hidden style={{ height }} />}
    <main style={{ paddingTop: entryGap, paddingBottom: bottomGap }}>
      {entry && <div style={{ marginBottom: contentGap }}>{entry}</div>}
      {children}
    </main>
  </div>;
}
