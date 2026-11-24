import localFont from "next/font/local";

// Self-hosted (Latin, variable weight) so dev/build never depend on fonts.gstatic.com.
export const inter = localFont({
  src: "./inter-latin-wght.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const spaceGrotesk = localFont({
  src: "./space-grotesk-latin-wght.woff2",
  weight: "300 700",
  variable: "--font-space-grotesk",
  display: "swap",
});

export const jetbrainsMono = localFont({
  src: "./jetbrains-mono-latin-wght.woff2",
  weight: "100 800",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const fontVariables = [inter, spaceGrotesk, jetbrainsMono].map((f) => f.variable).join(" ");
