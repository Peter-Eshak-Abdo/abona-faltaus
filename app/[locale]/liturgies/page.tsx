import LiturgyReader from "@/components/liturgy-reader/LiturgyReader";
import CopticFontPreload from "@/components/CopticFontPreload";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";

export default function LiturgiesPage() {
  return (
    <div>
      <CopticFontPreload />
      <LiturgyReader kind="mass" />
      <ReadingComfortToolbar />
    </div>
  );
}
