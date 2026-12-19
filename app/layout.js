import './globals.css';
import { Google_Sans, Inter } from 'next/font/google';
const sans = Google_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap' });
const text = Inter({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-text', display: 'swap' });
const SITE = 'https://thestatecraft.vercel.app';
const TITLE = 'thestatecraft | Contemporary Research on International Relations';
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
    <html lang="en" className={`${sans.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
