'use client';

import { useEffect, useState } from 'react';

export function InitialSplash(): React.ReactElement | null {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 2200);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return <div className="ek-initial-splash" role="status" aria-label="Loading Ekklesia">
    <img src="/branding/ekklesia-symbol-light.svg" alt="" className="ek-initial-splash__fallback" />
    <video className="ek-initial-splash__motion" src="/branding/ekklesia-logo-motion.mp4" autoPlay muted playsInline preload="metadata" onEnded={() => setVisible(false)} aria-hidden="true" />
  </div>;
}
