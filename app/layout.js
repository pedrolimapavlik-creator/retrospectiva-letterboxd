import "./globals.css";
export const metadata = { title: "Retrospectiva Letterboxd" };
export default function RootLayout({ children }) {
  return (
    <html lang="pt-PT">
      <body>{children}</body>
    </html>
  );
}
