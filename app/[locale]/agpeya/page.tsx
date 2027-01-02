import AgpeyaReader from "@/components/agpeya/AgpeyaReader";
import type { AgpeyaHourText, AgpeyaSections } from "@/lib/agpeya-data";
import common from "@/public/data/agpeya/common.json";

// Every hour begins with these, so they are in the page itself: something to read before the hour's own file arrives.
const START = ["opening", "thanksgiving-prayer", "psalm-50"];
const all = common.sections as unknown as AgpeyaSections;
const start: AgpeyaHourText = { id: "", groups: [{ ids: START }], sections: Object.fromEntries(START.map((id) => [id, all[id]])) };

export default function AgpeyaPage() {
  return <AgpeyaReader start={start} />;
}
