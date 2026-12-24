import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zara — AI Shopping Assistant for Sri Lanka',
  manifest: '/zara.webmanifest', icons: {icon:'/zara.svg'}, openGraph: {title:'Zara AI • Shop smarter. In your language.',description:'Explore Kapruka gifts, compare prices and track orders in Sri Lanka.',url:'https://zaraai-eta.vercel.app/'}, 
  description: 'Your AI-powered shopping companion for Kapruka.com. Search products, place orders, and track deliveries in English, Sinhala, or Singlish.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Sinhala:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono&display=swap"
          rel="stylesheet"
        />
      </head>
      <body style={{ margin: 0, padding: 0, overflow: 'hidden', height: '100vh' }}>
        {children}
      </body>
    </html>
  );
}