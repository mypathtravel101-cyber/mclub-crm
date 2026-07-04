import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MCLUB CRM",
  description: "MCLUB 會員俱樂部客戶關係管理系統",
  keywords: ["MCLUB", "CRM", "會員俱樂部", "客戶管理"],
  authors: [{ name: "MCLUB" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "MCLUB CRM",
    description: "MCLUB 會員俱樂部客戶關係管理系統",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
        <meta httpEquiv="Pragma" content="no-cache" />
        <meta httpEquiv="Expires" content="0" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                var TOKEN_KEY = 'mclub_crm_token';
                var token = localStorage.getItem(TOKEN_KEY);
                if (!token) {
                  fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: 'admin@mclub.com', password: 'demo123' })
                  }).then(function(r) { return r.json(); }).then(function(d) {
                    if (d.token) {
                      localStorage.setItem(TOKEN_KEY, d.token);
                      window.__MCLUB_AUTO_USER = d.user;
                      window.__MCLUB_AUTO_TOKEN = d.token;
                      window.dispatchEvent(new Event('mclub-auth'));
                    }
                  }).catch(function() {});
                }
              })();
            `,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}