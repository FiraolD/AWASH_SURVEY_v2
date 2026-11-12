import localFont from "next/font/local";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { ToastHost } from "@/components/ui/Toast";
import { Providers } from "./providers";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

const ethiopic = localFont({
  src: [
    {
      path: "../../public/fonts/NotoSansEthiopic-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/NotoSansEthiopic-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-ethiopic",
  display: "swap",
});

export const metadata = {
  title: "Awash Survey",
  description: "Motor damage survey · Awash Insurance",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="am" suppressHydrationWarning>
      <body
        className={`${plusJakarta.variable} ${jetbrainsMono.variable} ${ethiopic.variable} font-sans`}
      >
        <Providers>{children}</Providers>
        <ToastHost />
      </body>
    </html>
  );
}