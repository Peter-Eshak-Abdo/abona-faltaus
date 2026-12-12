import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import { naskh } from "@/components/liturgy-reader/fonts";

export default function LiturgiesPage() {
  return (
    <div className={naskh.variable}>
      <LiturgyReader kind="mass" />
    </div>
  );
}
