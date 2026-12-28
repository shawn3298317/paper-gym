"use client";
import type { ReactNode } from "react";
import { useAtlas, type Atlas, type AtlasSession, type AtlasView } from "@/lib/atlas";
import { NoAtlas, SiteHeader, Unsaved } from "./SiteHeader";
import { Notice } from "./ui";

/** The frame of the pages that show the atlas. */
export function PathPage({ at, children }: { at: string; children: (view: AtlasView, atlas: Atlas, session: AtlasSession) => ReactNode }) {
  const view = useAtlas(), { session, atlas } = view;
  return (
    <>
      <SiteHeader at={at}>{session?.offline ? <Unsaved /> : atlas && <span className="text-soft">{view.read} of {atlas.PAPERS.length} papers read</span>}</SiteHeader>
      {session && atlas && view.cards ? children(view, atlas, session) : session?.reply && !atlas ? <NoAtlas /> : session?.error ? <Notice className="m-5 sm:mx-10">The app cannot reach gym.py: {session.error}</Notice> : <main aria-busy="true" />}
    </>
  );
}
