"use client";

import { use } from "react";
import AskPage from "@/components/saraha/AskPage";

export default function SarahaBoxPage({ params }: { params: Promise<{ slug: string }> }) {
  return <AskPage slug={use(params).slug.toLowerCase()} />;
}
