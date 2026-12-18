"use client";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { copyWithToast } from "@/lib/share";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { useStoredState } from "@/lib/use-stored-state";
import { supabase } from "@/lib/supabase";
import { FaPlus, FaCopy, FaEdit, FaTrash, FaCheck, FaTimes, FaArrowLeft } from "react-icons/fa";

type DayHistory = { code: string; title: string };
const NO_HISTORY: DayHistory[] = [];

export default function DayPortalPage() {
  const tx = useTranslations("BibleUi");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [mode, setMode] = useState<"enter" | "create">("enter");
  const [error, setError] = useState("");
  const [history, setHistory] = useStoredState<DayHistory[]>("my_days_history", NO_HISTORY);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const saveHistory = (newCode: string, newTitle: string, existingHistory: DayHistory[] = history) => {
    const exists = existingHistory.some((h) => h.code === newCode);
    setHistory(
      exists
        ? existingHistory.map((h) => (h.code === newCode ? { ...h, title: newTitle } : h))
        : [{ code: newCode, title: newTitle }, ...existingHistory],
    );
  };

  const removeFromHistory = async (codeToRemove: string) => {
    if (!confirm(tx("deleteThisDayItWillBe"))) return;

    await supabase.from("meeting_days").delete().eq("code", codeToRemove);

    setHistory(history.filter((h) => h.code !== codeToRemove));
  };

  const handleEnterDay = async () => {
    if (code.length === 12) {
      const { data, error: dbError } = await supabase.from('meeting_days').select('title').eq('code', code).maybeSingle();
      if (dbError || !data) {
        setError(tx("theCodeIsWrongOrThe"));
        return;
      }
      saveHistory(code, data.title);
      router.push(`/bible/day/${code}`);
    } else {
      setError(tx("theCodeMustHave12Digits"));
    }
  };

  const [createdDayInfo, setCreatedDayInfo] = useState<{ code: string; title: string } | null>(null);

  const handleCreateDay = async () => {
    if (!title.trim()) {
      setError(tx("pleaseEnterAName"));
      return;
    }
    setIsCreating(true);
    setError("");

    const newCode = Math.floor(100000000000 + Math.random() * 900000000000).toString();

    const { error: dbError } = await supabase
      .from("meeting_days")
      .insert([{ code: newCode, title, verses: [] }]);

    if (dbError) {
      setError(tx("itCouldNotBeCreatedPlease"));
    } else {
      saveHistory(newCode, title);
      setCreatedDayInfo({ code: newCode, title });
      setTitle("");
    }
    setIsCreating(false);
  };

  const copyToClipboard = (text: string) => {
    void copyWithToast(text, tx("codeCopied", { code: text }));
  };

  const startEditing = (item: DayHistory) => {
    setEditingCode(item.code);
    setEditTitle(item.title);
  };

  const saveEditedTitle = async (code: string) => {
    if (!editTitle.trim()) return;
    await supabase.from("meeting_days").update({ title: editTitle }).eq("code", code);
    saveHistory(code, editTitle);
    setEditingCode(null);
  };

  return (
    <>
      <PageHeader title={tx("meetingVerses")} subtitle={tx("showVersesFullScreenAndArrange")} backHref="/bible" width="md" />
      <PageShell width="md">
        <SurfaceCard>
        <PillTabs
          stretch
          className="mb-4"
          label={tx("meetingVerses")}
          value={mode}
          onChange={(v) => { setMode(v); setError(""); }}
          options={[
            { value: "enter", label: tx("openWithACode") },
            { value: "create", label: tx("createNew") },
          ]}
        />

        {error && <ActionableErrorCard compact className="mb-4" code="server.not_found" title={error} component="bible/day" doing="open day" />}

        {mode === "enter" ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-2">{tx("code12Digits")}</label>
              <input
                type="text"
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full p-2 border rounded-xl text-center tracking-[0.2em] font-bold text-2xl bg-muted outline-none focus:ring-2 focus:ring-ring"
                dir="ltr"
                placeholder="123456789012"
              />
            </div>
            <button
              onClick={handleEnterDay}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-xl transition shadow-sm"
            >
              {tx("showVerses")}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {createdDayInfo && (
              <div className="bg-success/10 border border-success/30 p-2 rounded-2xl text-center space-y-2">
                <p className="text-xs font-bold text-success">
                  🎉 {tx("createdDay", { title: createdDayInfo.title })}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono font-black text-xl tracking-widest text-success bg-card px-4 py-4 rounded-xl border border-success/30" dir="ltr">
                    {createdDayInfo.code}
                  </span>
                  <button
                    onClick={() => copyToClipboard(createdDayInfo.code)}
                    className="p-4 bg-success hover:bg-success/90 text-success-foreground rounded-xl text-xs font-bold"
                    title={tx("copyCode")}
                  >
                    {tx("copy")}
                  </button>
                </div>
                <button
                  onClick={() => router.push(`/bible/day/${createdDayInfo.code}`)}
                  className="text-xs text-primary-readable font-bold hover:underline block mx-auto"
                >
                  {tx("goToTheVerses")}
                </button>
              </div>
            )}

            <div>
              <label className="block text-sm font-bold mb-4">{tx("dayNameOrTitle")}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-4 border rounded-xl font-bold bg-muted outline-none focus:ring-2 focus:ring-ring text-sm"
                placeholder={tx("eGYouthMeetingLove")}
              />
            </div>
            <button
              onClick={handleCreateDay}
              disabled={isCreating}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-xl transition shadow-sm flex items-center justify-center gap-4 text-sm"
            >
              {isCreating ? tx("creating") : <><FaPlus /> {tx("createCode")}</>}
            </button>
          </div>
        )}
        </SurfaceCard>

      {history.length > 0 && (
        <SurfaceCard className="mt-4">
          <h2 className="text-lg font-black mb-4">{tx("previous")}</h2>
          <div className="space-y-4">
            {history.map((item) => (
              <div key={item.code} className="bg-muted p-2 rounded-xl flex flex-col gap-2 border border-border">
                <div className="flex justify-between items-center">
                  {editingCode === item.code ? (
                    <div className="flex w-full gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 p-1 border rounded font-bold outline-none"
                      />
                      <button onClick={() => saveEditedTitle(item.code)} className="text-success p-2"><FaCheck /></button>
                      <button onClick={() => setEditingCode(null)} className="text-danger p-2"><FaTimes /></button>
                    </div>
                  ) : (
                    <>
                      <h3 className="font-bold text-md cursor-pointer hover:text-primary-readable transition" onClick={() => router.push(`/bible/day/${item.code}`)}>
                        {item.title}
                      </h3>
                      <span className="text-xs font-mono bg-muted px-2 py-1 rounded text-muted-foreground">
                        {item.code}
                      </span>
                    </>
                  )}
                </div>

                {editingCode !== item.code && (
                  <div className="flex justify-between items-center border-t border-border pt-2">
                    <button
                      onClick={() => router.push(`/bible/day/${item.code}`)}
                      className="text-sm text-primary-readable font-bold flex items-center gap-1 hover:underline"
                    >
                      {tx("open")} <FaArrowLeft aria-hidden size={10} className="ltr:rotate-180" />
                    </button>
                    <div className="flex gap-2">
                      <button onClick={() => copyToClipboard(item.code)} className="p-2 text-muted-foreground hover:text-primary-readable hover:bg-primary/15 rounded-lg transition" title={tx("copyCode")}>
                        <FaCopy />
                      </button>
                      <button onClick={() => startEditing(item)} className="p-2 text-muted-foreground hover:text-success hover:bg-success/15 rounded-lg transition" title={tx("rename")}>
                        <FaEdit />
                      </button>
                      <button onClick={() => removeFromHistory(item.code)} className="p-2 text-muted-foreground hover:text-danger hover:bg-danger/15 rounded-lg transition" title={tx("delete")}>
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}
      </PageShell>
    </>
  );
}
