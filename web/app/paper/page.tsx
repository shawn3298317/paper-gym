"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Paper } from "@/components/Paper";

function ById() {
  const id = useSearchParams().get("id") || "";
  return <Paper key={id} id={id} />;
}

export default function Page() {
  return <Suspense><ById /></Suspense>;
}
