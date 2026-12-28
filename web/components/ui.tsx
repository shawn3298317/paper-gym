"use client";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Look = "primary" | "plain" | "dark" | "onBrand";
const LOOK: Record<Look, string> = {
  primary: "bg-brand text-white font-semibold hover:bg-brand-deep",
  plain: "border-[1.5px] border-edge bg-page font-medium hover:border-ink",
  dark: "bg-ink text-page font-medium hover:opacity-85",
  onBrand: "bg-white text-[#2438c9] font-semibold hover:bg-brand-soft",
};
const SIZE = { md: "min-h-11 px-4 rounded-[9px]", lg: "min-h-13 px-6 rounded-[10px] text-[17px]" };
const shape = (look: Look, size: keyof typeof SIZE, extra = "") =>
  `inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 ${LOOK[look]} ${SIZE[size]} ${extra}`;

interface Shape { look?: Look; size?: keyof typeof SIZE; className?: string }
export const Button = ({ look = "plain", size = "md", className, ...rest }: Shape & Omit<ComponentProps<"button">, "className">) =>
  <button type="button" className={shape(look, size, className)} {...rest} />;
export const LinkButton = ({ look = "plain", size = "md", className, ...rest }: Shape & Omit<ComponentProps<typeof Link>, "className">) =>
  <Link className={shape(look, size, className)} {...rest} />;

/** One of a small set of views or filters. */
export const Chip = ({ on, children, ...rest }: { on: boolean } & ComponentProps<"button">) => (
  <button type="button" aria-pressed={on} {...rest}
    className={`inline-flex min-h-11 items-center gap-2 rounded-[9px] border-[1.5px] px-4 font-medium transition-colors ${on ? "border-ink bg-ink text-page" : "border-edge bg-page hover:border-ink"}`}>
    {children}
  </button>
);

export const Notice = ({ children, className = "" }: { children: ReactNode; className?: string }) =>
  <div className={`rounded-[10px] bg-bad-tint px-4 py-3 ${className}`}>{children}</div>;

/** The words and equations of a paper. */
export const Equation = ({ children, className = "" }: { children: ReactNode; className?: string }) =>
  <div className={`overflow-x-auto font-paper italic whitespace-pre-wrap ${className}`}>{children}</div>;

export const Arrow = ({ className = "", style }: { className?: string; style?: React.CSSProperties }) => (
  <svg aria-hidden="true" width="32" height="20" viewBox="0 0 36 20" className={className} style={style}>
    <path d="M1 10H32M24 3l9 7-9 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export type Tone = "good" | "bad" | "mid" | null;
const TONE = { good: "border-good bg-good-tint", bad: "border-bad bg-bad-tint", mid: "border-field bg-panel" };
const TAG = { good: "text-good", bad: "text-bad", mid: "text-soft" };

/** One answer to choose. After the choice it keeps its place and says how it did. */
export const Option = ({ text, tone, tag, why, ...rest }: { text: string; tone: Tone; tag?: string; why?: string } & Omit<ComponentProps<"button">, "children">) => (
  <button type="button" {...rest}
    className={`w-full rounded-[10px] border-[1.5px] px-[18px] py-3.5 text-left text-[17px] transition-colors ${tone ? TONE[tone] : "border-edge bg-page enabled:hover:border-link"}`}>
    <span className="flex min-h-7 items-center gap-4">
      <span className="min-w-0 flex-1">{text}</span>
      {tag && <span className={`flex-none text-[15px] font-semibold ${tone ? TAG[tone] : "text-soft"}`}>{tag}</span>}
    </span>
    {why && <span className="mt-1 block text-base text-soft">{why}</span>}
  </button>
);
