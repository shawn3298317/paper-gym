"use client";
import Link from "next/link";
import type { ReactNode } from "react";

const PAGES = [["Path", "/"], ["Defend", "/defend/"], ["Atlas", "/atlas/"]];

export function SiteHeader({ at, blue = false, children }: { at: string; blue?: boolean; children?: ReactNode }) {
  return (
    <header className={`flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-7 px-5 py-3 sm:px-10 ${blue ? "bg-brand text-white" : "border-b border-line"}`}>
      <strong className="text-[17px] font-semibold">Paper gym</strong>
      <nav aria-label="Main" className="flex flex-1 basis-auto flex-wrap gap-1">
        {PAGES.map(([name, href]) => (
          <Link key={name} href={href} aria-current={at === name ? "page" : undefined}
            className={`inline-flex h-11 items-center rounded-[9px] px-4 ${at === name ? "font-semibold" : "font-medium"} ${blue ? (at === name ? "bg-brand-deep" : "hover:bg-brand-deep") : at === name ? "bg-panel-deep" : "hover:bg-panel"}`}>
            {name}
          </Link>
        ))}
      </nav>
      {children}
    </header>
  );
}

export const Unsaved = () => <strong role="status" className="font-semibold text-bad">Not saved yet. Kept in this browser. Is gym.py running?</strong>;

export const NoAtlas = () => (
  <main className="mx-auto max-w-[1240px] px-5 py-12 sm:px-10">
    <h1 className="text-3xl font-semibold">The atlas is not on this computer</h1>
    <p className="mt-3 max-w-[60ch] text-soft">This page shows library/atlas.json. That file is personal and stays out of git, so copy it over from your other computer.</p>
  </main>
);
