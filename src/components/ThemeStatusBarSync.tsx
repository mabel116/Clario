'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';

function applyStatusBarColor(color: string) {
  document.documentElement.style.backgroundColor = color;

  const existingTags = document.querySelectorAll('meta[name="theme-color"]');
  if (existingTags.length === 0) {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', color);
    document.head.appendChild(meta);
    return;
  }

  // Keep a single authoritative meta[name="theme-color"] tag without media query
  // so iOS Safari / standalone PWA never falls back to a stale opposite-scheme tag.
  const primary = existingTags[0];
  primary.removeAttribute('media');
  primary.setAttribute('content', color);

  for (let i = 1; i < existingTags.length; i += 1) {
    existingTags[i].parentNode?.removeChild(existingTags[i]);
  }
}

export function ThemeStatusBarSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === 'dark' ? '#09090b' : '#ffffff';
    applyStatusBarColor(color);
  }, [resolvedTheme]);

  return null;
}
