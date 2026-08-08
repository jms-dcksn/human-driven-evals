import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Human-Driven Evals",
  description: "Local harness for building agent evaluators from human judgement.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="bg-white text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-100">
        {children}
      </body>
    </html>
  );
}
