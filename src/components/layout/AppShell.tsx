import type { ReactNode } from "react";
import { Navbar } from "./Navbar";

/** Site chrome. `immersive` = no top nav (MovieBox watch style). */
export function AppShell({
  children,
  hideFooter: _hideFooter,
  immersive = false,
}: {
  children: ReactNode;
  hideFooter?: boolean;
  immersive?: boolean;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      {!immersive && <Navbar />}
      <main className={`flex-1 ${immersive ? "pb-24" : "pb-28 pt-14 md:pt-16"}`}>
        {children}
      </main>
    </div>
  );
}
