import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import CopticFontPreload from "@/components/CopticFontPreload";

export default function TasbehaPage() {
  return (
    <div>
      <CopticFontPreload />
      <LiturgyReader kind="tasbeha" />
    </div>
  );
}
