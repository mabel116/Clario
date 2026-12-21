'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';

function applyStatusBarColor(color: string) {
  document.documentElement.style.backgroundColor = color;

  let clarioMeta = document.querySelector('meta[name="theme-color"][data-clario-theme="true"]');
  if (!clarioMeta) {
    clarioMeta = document.createElement('meta');
    clarioMeta.setAttribute('name', 'theme-color');
    clarioMeta.setAttribute('data-clario-theme', 'true');
    document.head.appendChild(clarioMeta);
  }
  clarioMeta.setAttribute('content', color);

  const allMetas = document.querySelectorAll('meta[name="theme-color"]');
  for (let i = 0; i < allMetas.length; i += 1) {
    if (allMetas[i] !== clarioMeta) {
      allMetas[i].setAttribute('content', color);
    }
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
