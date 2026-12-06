// Lets people add the app to their phone's home screen with its own icon.
export default function manifest() {
  return {
    name: 'Pantry to Plate',
    short_name: 'Pantry to Plate',
    description: 'Two dinner ideas from what you already have.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f3efe3',
    theme_color: '#2f4a2a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
