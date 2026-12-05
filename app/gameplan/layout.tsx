import type { Metadata, Viewport } from "next";
import "./gameplan.css";

export const metadata: Metadata = {
  title: "PSS Game Plan",
  description: "Peace Soccer School leadership board: scorecard, rocks, to-dos, issues and the Friday L10.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=IBM+Plex+Sans:wght@400;500;600&display=swap" />
      <div className="gp">{children}</div>
    </>
  );
}
