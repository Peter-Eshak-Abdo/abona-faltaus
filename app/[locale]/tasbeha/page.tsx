import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import { naskh } from "@/components/liturgy-reader/fonts";

export default function TasbehaPage() {
  return (
    <div className={naskh.variable}>
      <LiturgyReader kind="tasbeha" />
    </div>
  );
}
