import './globals.css';

export const metadata = {
  title: 'Pantry to Plate: two dinner ideas from what you have',
  description: 'Describe what is in your fridge and pantry. Get two dinner ideas, see what is missing before you pick, and cook step by step.',
  applicationName: 'Pantry to Plate',
  appleWebApp: { capable: true, title: 'Pantry to Plate', statusBarStyle: 'default' },
  openGraph: {
    title: 'Pantry to Plate',
    description: 'Two dinner ideas from what you already have. See what you are missing before you pick.',
    images: [{ url: '/icon-512.png', width: 512, height: 512 }],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f3efe3',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,800&family=Inter:wght@400;500;600&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
