import './globals.css';
const SITE = 'https://thestatecraft.vercel.app';
const TITLE = 'the statecraft · New research in IR and political science';
const DESC = 'The newest articles from 677 SCImago-ranked Political Science and International Relations journals, Q1 to Q4, plus world politics news. Filter by topic, rank and date. Free.';
export const metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESC,
  applicationName: 'the statecraft',
  openGraph: { type: 'website', siteName: 'the statecraft', title: TITLE, description: DESC, url: '/', locale: 'en_US' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC }
};
export const viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f9f8' }, { media: '(prefers-color-scheme: dark)', color: '#0d1615' }] };
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Inter:wght@400;500&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
