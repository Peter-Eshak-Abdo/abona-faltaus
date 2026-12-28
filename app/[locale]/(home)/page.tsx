export const revalidate = 3600; // ISR: كاش للصفحة الرئيسية لمدة ساعة لتقليل TTFB من 3.8 ثانية إلى أقل من 100ms
import type { Metadata } from "next";
import HomeClient from "@/components/home/HomeClient";
import { languageAlternates, localizedPath } from "@/lib/route-metadata";

// Here, not in the layout: a page without its own address would otherwise claim to be the home page.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const path = localizedPath("/", (await params).locale);
  return { alternates: { canonical: path, languages: languageAlternates("/") } };
}

export default function Home() {
  return <HomeClient />;
}
