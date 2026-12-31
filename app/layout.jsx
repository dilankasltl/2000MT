import './globals.css';

export const metadata = {
  title: 'SUN TWS — MISSION 2,000 MT | Live Milestone Tracker',
  description: 'Four Plants. One Team. One Historic Milestone. Live MT tracking with Excel/CSV sync and automatic WhatsApp celebration alerts.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
