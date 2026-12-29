import "./globals.css";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppProviders } from "@/components/layout/app-providers";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plus-jakarta-sans",
});

export const metadata = {
  title: "Kinfolk — Family Dashboard",
  description: "A thoughtful place to organize family life.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${plusJakartaSans.variable} font-sans antialiased`}><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
