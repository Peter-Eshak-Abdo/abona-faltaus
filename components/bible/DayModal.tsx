import { Button } from "@/components/ui/button";
import type { BookObj } from "@/lib/bible-utils";
import { useLocale, useTranslations } from "next-intl";
import { ReportIssueButton } from "@/components/errors/ReportIssue";
import { Link } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase";
import { useState } from "react"
import { shortBookNames } from "@/lib/books";
import Modal from "@/components/shell/Modal";
import { Input } from "@/components/ui/input";

type DayModalProps = {
  book: BookObj;
  chapter: number;
  selectedVerses: number[];
  setSelectedVerses: (verses: number[]) => void;
  onClose: () => void;
};

export default function DayModal({
  book: activeBook,
  chapter,
  selectedVerses,
  setSelectedVerses,
  onClose,
}: DayModalProps) {
  const tx = useTranslations("BibleUi");
  const locale = useLocale();
  const [dayCodeInput, setDayCodeInput] = useState("");
  const [dayMessage, setDayMessage] = useState("");
  const [isAddingToDay, setIsAddingToDay] = useState(false);

  const handleAddToDay = async () => {
    if (!dayCodeInput || dayCodeInput.length !== 12) {
      setDayMessage(tx("pleaseEnterAValid12Digit"));
      return;
    }

    setIsAddingToDay(true);
    setDayMessage("");

    try {
      const { data: dayData, error: fetchError } = await supabase
        .from('meeting_days')
        .select('title, verses')
        .eq('code', dayCodeInput)
        .single();

      if (fetchError || !dayData) {
        setDayMessage(tx("noDayWasFoundWithThis"));
        setIsAddingToDay(false);
        return;
      }

      const activeChapter = activeBook.chapters[chapter];

      if (!activeChapter) {
        setDayMessage(tx("theSelectedVersesCouldNotBe"));
        setIsAddingToDay(false);
        return;
      }

      const shortName = shortBookNames[activeBook.abbrev as keyof typeof shortBookNames] || activeBook.name;
      const chapterNum = chapter + 1;

      const newVerses = [...selectedVerses].sort((a, b) => a - b).map(vNum => {
        const vObj = activeChapter.find(v => v.verse === vNum);
        return {
          id: Math.random().toString(36).substring(2, 11),
          text: vObj?.text_vocalized || "",
          ref: `${shortName} ${chapterNum}:${vNum}`,
          wordsConfig: {}
        };
      });

      const updatedVerses = [...(dayData.verses || []), ...newVerses];

      const { error: updateError } = await supabase
        .from('meeting_days')
        .update({ verses: updatedVerses })
        .eq('code', dayCodeInput);

      if (updateError) throw updateError;

      localStorage.setItem("last_day_code", dayCodeInput);
      const meetingName = dayData.title ? ` (${dayData.title})` : "";
      setDayMessage(tx("addedTo", { name: meetingName }));
      setTimeout(() => {
        onClose();
        setDayMessage("");
        setSelectedVerses([]);
      }, 1500);

    } catch (error) {
      console.error(error);
      setDayMessage(tx("theVersesCouldNotBeAdded"));
    }
    setIsAddingToDay(false);
  };

  return (
    <Modal title={tx("addVersesToAMeeting")} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{tx("enterTheDayS12Digit")}</p>
        {dayMessage && (
          <div role="status" className={`rounded-xl p-3 text-center text-sm font-bold ${dayMessage.startsWith("✅") ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}>
            {dayMessage}
            {!dayMessage.startsWith("✅") && <ReportIssueButton locale={locale} context={{ code: "server.error", summary: dayMessage, component: "DayModal", action: "add verses to a meeting" }} />}
          </div>
        )}
        <Input
          inputMode="numeric"
          maxLength={12}
          aria-label={tx("code12Digits")}
          value={dayCodeInput}
          onChange={(e) => setDayCodeInput(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder={tx("eG123456789012")}
          className="text-center text-lg font-bold tracking-widest"
          dir="ltr"
        />
        <Button onClick={handleAddToDay} disabled={isAddingToDay || dayCodeInput.length !== 12} className="w-full">
          {isAddingToDay ? tx("adding") : tx("addNow")}
        </Button>
        <Link href="/bible/day" className="flex min-h-11 items-center justify-center text-sm font-bold text-primary-readable hover:underline">
          {tx("noCodeCreateANewMeeting")}
        </Link>
      </div>
    </Modal>
  );
}
