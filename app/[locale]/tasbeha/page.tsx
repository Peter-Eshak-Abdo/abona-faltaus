import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import { naskh } from "@/components/liturgy-reader/fonts";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";

export default function TasbehaPage() {
  return (
    <div className={naskh.variable}>
      <LiturgyReader kind="tasbeha" />
      <ReadingComfortToolbar />
    </div>
  );
}
