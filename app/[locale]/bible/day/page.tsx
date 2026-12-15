"use client";
import { copyWithToast } from "@/lib/share";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { useStoredState } from "@/lib/use-stored-state";
import { supabase } from "@/lib/supabase";
import { FaBookOpen, FaPlus, FaCopy, FaEdit, FaTrash, FaCheck, FaTimes, FaArrowLeft } from "react-icons/fa";
import BackButton from "@/components/navigation/BackButton";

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
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-start p-2 text-zinc-900 dark:text-zinc-100 font-arabic pt-4">
      <div className="max-w-md w-full bg-white dark:bg-zinc-900 p-4 rounded-3xl shadow-xl border border-zinc-200 dark:border-zinc-800 mb-4">

        <div className="flex items-center gap-2">
          <div className="relative">
            <div className="w-12 h-12 rounded-full overflow-hidden relative flex items-center justify-center">
              <BackButton fallbackUrl="/bible" />
            </div>
          </div>
          <div className="flex flex-row">
            <FaBookOpen size={18} />
            <div className="flex flex-col">
              <h1 className="text-2xl font-black text-start ps-2">{tx("meetingVerses")}</h1>
              <span className="text-xs text-[#564243] flex items-center">
                <p className="text-center text-zinc-500 dark:text-zinc-300 mb-4 text-sm">{tx("showVersesFullScreenAndArrange")}</p>
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-2 mb-4 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
          <button
            className={`flex-1 py-0.5 font-bold rounded-lg transition ${mode === "enter" ? "bg-white dark:bg-zinc-700 shadow text-blue-600 dark:text-blue-300" : "text-zinc-500 dark:text-zinc-300"}`}
            onClick={() => { setMode("enter"); setError(""); }}
          >
            {tx("openWithACode")}
          </button>
          <button
            className={`flex-1 py-0.5 font-bold rounded-lg transition ${mode === "create" ? "bg-white dark:bg-zinc-700 shadow text-blue-600 dark:text-blue-300" : "text-zinc-500 dark:text-zinc-300"}`}
            onClick={() => { setMode("create"); setError(""); }}
          >
            {tx("createNew")}
          </button>
        </div>

        {error && <p className="text-red-500 text-sm text-center font-bold mb-4">{error}</p>}

        {mode === "enter" ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-2">{tx("code12Digits")}</label>
              <input
                type="text"
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full p-2 border rounded-xl text-center tracking-[0.2em] font-bold text-2xl bg-zinc-50 dark:bg-zinc-800 dark:border-zinc-700 outline-none focus:ring-2 focus:ring-blue-500"
                dir="ltr"
                placeholder="123456789012"
              />
            </div>
            <button
              onClick={handleEnterDay}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition shadow-lg shadow-blue-500/30"
            >
              {tx("showVerses")}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {createdDayInfo && (
              <div className="bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 p-2 rounded-2xl text-center space-y-2">
                <p className="text-xs font-bold text-green-700 dark:text-green-300">
                  🎉 {tx("createdDay", { title: createdDayInfo.title })}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono font-black text-xl tracking-widest text-green-900 dark:text-green-200 bg-white dark:bg-zinc-800 px-4 py-4 rounded-xl border border-green-300 dark:border-green-700" dir="ltr">
                    {createdDayInfo.code}
                  </span>
                  <button
                    onClick={() => copyToClipboard(createdDayInfo.code)}
                    className="p-4 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold"
                    title={tx("copyCode")}
                  >
                    {tx("copy")}
                  </button>
                </div>
                <button
                  onClick={() => router.push(`/bible/day/${createdDayInfo.code}`)}
                  className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline block mx-auto"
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
                className="w-full p-4 border rounded-xl font-bold bg-zinc-50 dark:bg-zinc-800 dark:border-zinc-700 outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                placeholder={tx("eGYouthMeetingLove")}
              />
            </div>
            <button
              onClick={handleCreateDay}
              disabled={isCreating}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition shadow-lg shadow-blue-500/30 flex items-center justify-center gap-4 text-sm"
            >
              {isCreating ? tx("creating") : <><FaPlus /> {tx("createCode")}</>}
            </button>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 p-4 rounded-3xl shadow border border-zinc-200 dark:border-zinc-800">
          <h2 className="text-lg font-black mb-4">{tx("previous")}</h2>
          <div className="space-y-4">
            {history.map((item) => (
              <div key={item.code} className="bg-zinc-50 dark:bg-zinc-800 p-2 rounded-xl flex flex-col gap-2 border border-zinc-100 dark:border-zinc-700">
                <div className="flex justify-between items-center">
                  {editingCode === item.code ? (
                    <div className="flex w-full gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 p-1 border rounded font-bold dark:bg-zinc-700 dark:border-zinc-600 outline-none"
                      />
                      <button onClick={() => saveEditedTitle(item.code)} className="text-green-600 p-2"><FaCheck /></button>
                      <button onClick={() => setEditingCode(null)} className="text-red-500 p-2"><FaTimes /></button>
                    </div>
                  ) : (
                    <>
                      <h3 className="font-bold text-md cursor-pointer hover:text-blue-600 transition" onClick={() => router.push(`/bible/day/${item.code}`)}>
                        {item.title}
                      </h3>
                      <span className="text-xs font-mono bg-zinc-200 dark:bg-zinc-700 px-2 py-1 rounded text-zinc-600 dark:text-zinc-300">
                        {item.code}
                      </span>
                    </>
                  )}
                </div>

                {editingCode !== item.code && (
                  <div className="flex justify-between items-center border-t border-zinc-200 dark:border-zinc-700 pt-2">
                    <button
                      onClick={() => router.push(`/bible/day/${item.code}`)}
                      className="text-sm text-blue-600 dark:text-blue-300 font-bold flex items-center gap-1 hover:underline"
                    >
                      {tx("open")} <FaArrowLeft aria-hidden size={10} className="ltr:rotate-180" />
                    </button>
                    <div className="flex gap-2">
                      <button onClick={() => copyToClipboard(item.code)} className="p-2 text-zinc-500 dark:text-zinc-300 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition" title={tx("copyCode")}>
                        <FaCopy />
                      </button>
                      <button onClick={() => startEditing(item)} className="p-2 text-zinc-500 dark:text-zinc-300 hover:text-green-500 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg transition" title={tx("rename")}>
                        <FaEdit />
                      </button>
                      <button onClick={() => removeFromHistory(item.code)} className="p-2 text-zinc-500 dark:text-zinc-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition" title={tx("delete")}>
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
