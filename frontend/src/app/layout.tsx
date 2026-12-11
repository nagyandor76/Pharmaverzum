import type { Metadata } from "next";
import localFont from "next/font/local";
import { Shell, type ShellCounts } from "@/components/Shell";
import { getSession, serverApi } from "@/lib/server-api";
import type { BookingItem, Notifications, Thread } from "@/lib/types";
import "./globals.css";

const montserrat = localFont({
  src: [
    { path: "../fonts/mont-latin.woff2", weight: "400 700", style: "normal" },
    { path: "../fonts/mont-latinext.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--font-mont",
  display: "swap",
});

const SITE = process.env.PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Pharmaverzum – helyettesítés, állás, patika-adásvétel", template: "%s · Pharmaverzum" },
  description:
    "A Pharmaverzum összeköti a gyógyszertárakat és a gyógyszerészeket: helyettesítés naptárból, gyógyszerészi állások, eladó patikák és apróhirdetések.",
  openGraph: { siteName: "Pharmaverzum", locale: "hu_HU", type: "website" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  let counts: ShellCounts = { bookings: 0, messages: 0 };
  let notifications: Notifications | null = null;
  if (session) {
    const [items, threads, notifs] = await Promise.all([
      serverApi<BookingItem[]>("/api/bookings"),
      serverApi<Thread[]>("/api/threads"),
      serverApi<Notifications>("/api/notifications"),
    ]);
    const todo = (items ?? []).filter((x) =>
      session.mode === "pharmacist" ? x.state === "request_pending" : x.canReview,
    ).length;
    counts = { bookings: todo, messages: (threads ?? []).filter((t) => t.unread).length };
    notifications = notifs;
  }
  return (
    <html lang="hu" className={montserrat.variable}>
      <body>
        <Shell session={session} counts={counts} notifications={notifications}>{children}</Shell>
      </body>
    </html>
  );
}
