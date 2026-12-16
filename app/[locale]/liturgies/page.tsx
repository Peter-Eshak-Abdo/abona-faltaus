import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import CopticFontPreload from "@/components/CopticFontPreload";

export default function LiturgiesPage() {
  return (
    <div>
      <CopticFontPreload />
      <LiturgyReader kind="mass" />
    </div>
  );
}
