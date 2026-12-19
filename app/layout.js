import './globals.css';
export const metadata = {
  title: 'Statecraft · New research in IR and political science',
  description: 'The newest articles from SCImago-ranked Political Science and International Relations journals, plus world politics news. Filter by topic, rank and date; save to your library.'
};
export const viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f6f2' }, { media: '(prefers-color-scheme: dark)', color: '#0f1420' }] };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
