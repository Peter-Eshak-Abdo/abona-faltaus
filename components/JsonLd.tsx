import { scriptJson } from "@/lib/inline-script";

/** Structured data in the HTML itself, where crawlers that run no scripts find it. Never user text. */
export default function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: scriptJson(data) }} />;
}
