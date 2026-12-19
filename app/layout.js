import './globals.css';
export const metadata = {
  title: 'Statecraft · New research in IR and political science',
  description: 'The newest articles from SCImago-ranked Political Science and International Relations journals, plus world politics news. Filter by topic, rank and date; save to your library.'
};
export const viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f9f8' }, { media: '(prefers-color-scheme: dark)', color: '#0d1615' }] };
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
