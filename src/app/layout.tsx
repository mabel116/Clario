import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "../components/ThemeProvider";
import { AuthProvider } from "../lib/auth/provider";
import { PowerSyncProvider } from "../lib/sync/provider";
import { PWARegistration } from "../components/PWARegistration";
import { ToastProvider } from "../components/Toast";
import { ThemeStatusBarSync } from "../components/ThemeStatusBarSync";

export const metadata: Metadata = {
  title: "Clario — Offline-First Freelance Workspace",
  description: "Instant financial clarity and client management for solo creative freelancers.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Clario',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('clario_theme') || localStorage.getItem('theme');
                  var isDark = stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  var color = isDark ? '#09090b' : '#ffffff';
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                  document.documentElement.style.backgroundColor = color;
                  var metas = document.querySelectorAll('meta[name="theme-color"]');
                  if (metas.length === 0) {
                    var meta = document.createElement('meta');
                    meta.setAttribute('name', 'theme-color');
                    meta.setAttribute('content', color);
                    document.head.appendChild(meta);
                  } else {
                    metas[0].removeAttribute('media');
                    metas[0].setAttribute('content', color);
                    for (var i = 1; i < metas.length; i++) {
                      if (metas[i].parentNode) metas[i].parentNode.removeChild(metas[i]);
                    }
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="antialiased min-h-screen bg-background text-foreground" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          storageKey="clario_theme"
          disableTransitionOnChange
        >
          <ThemeStatusBarSync />
          <AuthProvider>
            <PowerSyncProvider>
              <ToastProvider>
                {children}
                <PWARegistration />
              </ToastProvider>
            </PowerSyncProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
