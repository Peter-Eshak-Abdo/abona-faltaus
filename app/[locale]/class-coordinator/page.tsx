"use client";
import { copyWithToast } from "@/lib/share";
import { useLocale, useTranslations } from "next-intl";
import { dateLocale } from "@/lib/date-locale";

import React, { useState } from "react";
import BackButton from "@/components/navigation/BackButton";
import {
  Users,
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  Share2,
  FileText,
  Printer,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Servant,
  MeetingSlotConfig,
  ScheduleConfig,
  ScheduledMeeting,
  generateClassSchedule,
} from "@/lib/class-coordinator-scheduler";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const INITIAL_SERVANTS = (tx: (key: string) => string): Servant[] => ([
  { id: "s1", name: tx("peter"), phone: "01200000001", restrictedSlots: [], unavailableDates: [] },
  { id: "s2", name: tx("mina"), phone: "01200000002", restrictedSlots: [1], unavailableDates: [] },
  { id: "s3", name: tx("kyrillos"), phone: "01200000003", restrictedSlots: [], unavailableDates: [] },
  { id: "s4", name: tx("marina"), phone: "01200000004", restrictedSlots: [], unavailableDates: [] },
  { id: "s5", name: tx("fady"), phone: "01200000005", restrictedSlots: [], unavailableDates: [] },
  { id: "s6", name: tx("sara"), phone: "01200000006", restrictedSlots: [], unavailableDates: [] },
]);

const INITIAL_SLOTS = (tx: (key: string) => string): MeetingSlotConfig[] => ([
  { slotIndex: 1, defaultTitle: tx("partOneBibleDoctrine"), servantsNeeded: 1, alternateWeekly: false },
  { slotIndex: 2, defaultTitle: tx("partTwoRitesCopticActivities"), servantsNeeded: 1, alternateWeekly: false },
]);

export default function ClassCoordinatorPage() {
  const tx = useTranslations("Coordinator");
  const locale = useLocale();
  const dateOf = (m: { dateStr: string; formattedDateAr: string }) =>
    locale === "ar"
      ? m.formattedDateAr
      : new Date(`${m.dateStr}T12:00:00`).toLocaleDateString(dateLocale(locale), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const [meetingName, setMeetingName] = useState(tx("servantsPreparationAndSecondaryMeeting"));
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [meetingDayOfWeek, setMeetingDayOfWeek] = useState(5); // الجمعة
  const [numberOfWeeks, setNumberOfWeeks] = useState(10);
  const [minSpacingWeeks, setMinSpacingWeeks] = useState(2);

  const [slots] = useState<MeetingSlotConfig[]>(() => INITIAL_SLOTS(tx));
  const [servants, setServants] = useState<Servant[]>(() => INITIAL_SERVANTS(tx));
  const [schedule, setSchedule] = useState<ScheduledMeeting[]>([]);

  // New servant modal/inputs
  const [newServantName, setNewServantName] = useState("");
  const [newServantPhone, setNewServantPhone] = useState("");
  const [activeTab, setActiveTab] = useState<"schedule" | "servants" | "settings">("schedule");

  // Generate schedule
  const handleGenerate = () => {
    if (servants.length < 2) {
      toast.error(tx("addAtLeastTwoServantsTo"));
      return;
    }

    const config: ScheduleConfig = {
      startDate,
      numberOfWeeks,
      meetingDayOfWeek,
      minWeeksBetweenLessons: minSpacingWeeks,
      slots,
    };

    const result = generateClassSchedule(servants, config);
    setSchedule(result);
    setActiveTab("schedule");
    toast.success(tx("theScheduleWasCreated"));
  };

  // Add new servant
  const handleAddServant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServantName.trim()) return;

    const newS: Servant = {
      id: `s_${Date.now()}`,
      name: newServantName.trim(),
      phone: newServantPhone.trim() || undefined,
      restrictedSlots: [],
      unavailableDates: [],
    };

    setServants((prev) => [...prev, newS]);
    setNewServantName("");
    setNewServantPhone("");
    toast.success(tx("servantAdded", { name: newS.name }));
  };

  // Remove servant
  const handleRemoveServant = (id: string) => {
    setServants((prev) => prev.filter((s) => s.id !== id));
  };

  // Toggle slot restriction
  const handleToggleSlotRestriction = (servantId: string, slotIdx: number) => {
    setServants((prev) =>
      prev.map((s) => {
        if (s.id !== servantId) return s;
        const exists = s.restrictedSlots.includes(slotIdx);
        return {
          ...s,
          restrictedSlots: exists
            ? s.restrictedSlots.filter((x) => x !== slotIdx)
            : [...s.restrictedSlots, slotIdx],
        };
      })
    );
  };

  // Update lesson title in schedule
  const handleUpdateLessonTitle = (weekIdx: number, slotIdx: number, newTitle: string) => {
    setSchedule((prev) =>
      prev.map((meeting) => {
        if (meeting.weekIndex !== weekIdx) return meeting;
        return {
          ...meeting,
          slots: meeting.slots.map((sl) => {
            if (sl.slotIndex !== slotIdx) return sl;
            return { ...sl, lessonTitle: newTitle };
          }),
        };
      })
    );
  };

  // Update assigned servant manually
  const handleManualServantChange = (
    weekIdx: number,
    slotIdx: number,
    servantOrderIdx: number,
    newServantId: string
  ) => {
    setSchedule((prev) =>
      prev.map((meeting) => {
        if (meeting.weekIndex !== weekIdx) return meeting;
        return {
          ...meeting,
          slots: meeting.slots.map((sl) => {
            if (sl.slotIndex !== slotIdx) return sl;
            const updatedIds = [...sl.assignedServantIds];
            updatedIds[servantOrderIdx] = newServantId;
            return { ...sl, assignedServantIds: updatedIds };
          }),
        };
      })
    );
    toast.success(tx("assignedServantUpdated"));
  };

  // Export to Word (.doc)
  const handleExportWord = () => {
    if (schedule.length === 0) {
      toast.error(tx("pleaseCreateTheScheduleFirst"));
      return;
    }

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>${meetingName}</title>
        <style>
          body { font-family: 'Arial', sans-serif; direction: rtl; text-align: right; margin: 20px; }
          h1 { color: #4A0012; text-align: center; margin-bottom: 5px; }
          h3 { color: #735C00; text-align: center; margin-top: 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #999; padding: 10px; text-align: center; font-size: 13px; }
          th { background-color: #4A0012; color: #FFF; font-weight: bold; }
          tr:nth-child(even) { background-color: #F8F6F0; }
        </style>
      </head>
      <body>
        <h1>{tx("churchOfStMaryAndThe")}</h1>
        <h3>${tx("scheduleFor", { name: meetingName })}</h3>
        <table>
          <thead>
            <tr>
              <th>{tx("week")}</th>
              <th>{tx("date")}</th>
              ${slots.map((s) => `<th>${s.defaultTitle}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${schedule
              .map((m) => {
                const slotCells = m.slots
                  .map((sl) => {
                    const servantNames = sl.assignedServantIds
                      .map((id) => servants.find((s) => s.id === id)?.name || tx("notSet"))
                      .join(" + ");
                    const lesson = sl.lessonTitle ? `<br/><small style="color:#555">${tx("topicN", { title: sl.lessonTitle })}</small>` : "";
                    return `<td><strong>${servantNames}</strong>${lesson}</td>`;
                  })
                  .join("");
                return `<tr><td>${m.weekIndex}</td><td>${dateOf(m)}</td>${slotCells}</tr>`;
              })
              .join("")}
          </tbody>
        </table>
        <p style="margin-top: 30px; text-align: center; color: #777;">{tx("madeWithAbounaFaltaous")}</p>
      </body>
      </html>
    `;

    const blob = new Blob(["\ufeff" + html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tx("fileName")}_${startDate}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(tx("wordFileExported"));
  };

  // Copy WhatsApp Summary
  const handleCopyWhatsApp = () => {
    if (schedule.length === 0) return;

    let text = `✝️ *${tx("scheduleFor", { name: meetingName })}*\n\n`;
    schedule.forEach((m) => {
      text += `📅 *${tx("weekN", { n: m.weekIndex })} (${dateOf(m)}):*\n`;
      m.slots.forEach((sl) => {
        const names = sl.assignedServantIds
          .map((id) => servants.find((s) => s.id === id)?.name || "—")
          .join(tx("and"));
        text += `   ▫️ ${sl.slotTitle}: *${names}*`;
        if (sl.lessonTitle) text += ` (${tx("topicN", { title: sl.lessonTitle })})`;
        text += `\n`;
      });
      text += `\n`;
    });
    text += tx("prayForUs");

    void copyWithToast(text, tx("scheduleCopiedForWhatsApp"));
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 pb-80 print:bg-white print:text-black">
      {/* Header */}
      <header className="border-b border-[#EBE9E0] dark:border-neutral-800 bg-white/85 dark:bg-neutral-900/85 backdrop-blur-md sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BackButton />
            <div>
              <h1 className="text-lg md:text-xl font-black text-[#4A0012] dark:text-amber-400 flex items-center gap-2">
                <Users className="w-8 h-8 text-amber-600" />
                {tx("classCoordinatorServantsSchedule")}
              </h1>
              <p className="text-xs text-stone-500 dark:text-neutral-400">
                {tx("aFairBalancedRotaThatRespects")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-stone-100 dark:bg-neutral-800 p-2 sm:p-4 rounded-xl flex flex-wrap items-center gap-2 sm:gap-4 border border-stone-200 dark:border-neutral-700">
              <button
                onClick={() => setActiveTab("schedule")}
                className={cn(
                  "px-4 py-2 rounded-lg text-xs font-bold transition",
                  activeTab === "schedule"
                    ? "bg-[#4A0012] text-white shadow-sm"
                    : "text-stone-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                )}
              >
                {tx("scheduleTab", { count: schedule.length })}
              </button>
              <button
                onClick={() => setActiveTab("servants")}
                className={cn(
                  "px-4 py-2 rounded-lg text-xs font-bold transition",
                  activeTab === "servants"
                    ? "bg-[#4A0012] text-white shadow-sm"
                    : "text-stone-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                )}
              >
                {tx("servantsTab", { count: servants.length })}
              </button>
              <button
                onClick={() => setActiveTab("settings")}
                className={cn(
                  "px-4 py-2 rounded-lg text-xs font-bold transition",
                  activeTab === "settings"
                    ? "bg-[#4A0012] text-white shadow-sm"
                    : "text-stone-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                )}
              >
                {tx("settings")}
              </button>
            </div>
          </div>
        </div>
      </header>

      <div data-page-main className="max-w-7xl mx-auto px-4 py-6 space-y-2">
        {/* Printable Header for print only */}
        <div className="hidden print:block text-center border-b pb-2 mb-2">
          <h2 className="text-xl font-bold">{tx("churchOfStMarySundaySchool")}</h2>
          <h3 className="text-base font-semibold mt-4">{tx("scheduleFor", { name: meetingName })}</h3>
          <p className="text-xs text-gray-600">{tx("startsOn", { date: startDate })}</p>
        </div>

        {/* Tab 1: Schedule Table View */}
        {activeTab === "schedule" && (
          <div className="space-y-2">
            {/* Action Bar */}
            <div className="flex items-center justify-between flex-wrap gap-8 print:hidden">
              <div className="flex items-center gap-1">
                <Button
                  onClick={handleGenerate}
                  className="bg-[#4A0012] hover:bg-[#6B1124] text-amber-200 font-bold text-xs rounded-xl shadow-md gap-2 px-4 py-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  {schedule.length > 0 ? tx("shuffleAgainFairly") : tx("createTheSchedule")}
                </Button>

                {schedule.length > 0 && (
                  <Badge variant="outline" className="bg-amber-50 dark:bg-neutral-900 border-amber-300 text-amber-900 dark:text-amber-300 text-xs font-bold">
                    {tx("weeksPlanned", { count: schedule.length })}
                  </Badge>
                )}
              </div>

              {schedule.length > 0 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={handleExportWord}
                    className="rounded-xl text-xs font-bold border-stone-300 dark:border-neutral-700 gap-2"
                  >
                    <FileText className="w-14 h-14 text-blue-600" />
                    {tx("downloadWordDoc")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => window.print()}
                    className="rounded-xl text-xs font-bold border-stone-300 dark:border-neutral-700 gap-2"
                  >
                    <Printer className="w-14 h-14 text-stone-600 dark:text-stone-300" />
                    {tx("printPDF")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleCopyWhatsApp}
                    className="rounded-xl text-xs font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 gap-2"
                  >
                    <Share2 className="w-14 h-14" />
                    {tx("copyForWhatsApp")}
                  </Button>
                </div>
              )}
            </div>

            {/* Schedule Table */}
            {schedule.length === 0 ? (
              <Card className="rounded-3xl border-dashed border-2 border-amber-900/20 dark:border-amber-500/20 bg-white/50 dark:bg-neutral-900/50 p-4 text-center">
                <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 mx-auto flex items-center justify-center mb-12">
                  <CalendarIcon className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-[#4A0012] dark:text-amber-300">
                  {tx("noScheduleYet")}
                </h3>
                <p className="text-xs text-stone-500 dark:text-neutral-400 max-w-sm mx-auto mt-4 mb-2 leading-relaxed">
                  {tx("checkTheServantsAndPartsThen")}
                </p>
                <Button
                  onClick={handleGenerate}
                  className="bg-[#4A0012] hover:bg-[#6B1124] text-white font-bold text-xs rounded-xl px-4 py-2 shadow-lg"
                >
                  {tx("createSchedule")}
                </Button>
              </Card>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#EBE9E0] dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#4A0012] text-white border-b border-[#4A0012]">
                      <th className="p-4 font-bold w-16 text-center">{tx("week")}</th>
                      <th className="p-4 font-bold w-48">{tx("meetingDate")}</th>
                      {slots.map((s) => (
                        <th key={s.slotIndex} className="p-2 font-bold">
                          {s.defaultTitle}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-neutral-800">
                    {schedule.map((meeting) => (
                      <tr key={meeting.weekIndex} className="hover:bg-stone-50/80 dark:hover:bg-neutral-800/40 transition">
                        <td className="p-2 font-black text-center font-mono text-stone-500">
                          {meeting.weekIndex}
                        </td>
                        <td className="p-2 font-bold text-stone-900 dark:text-white whitespace-nowrap">
                          {dateOf(meeting)}
                        </td>
                        {meeting.slots.map((sl) => (
                          <td key={sl.slotIndex} className="p-2 space-y-2">
                            {/* Assigned Servant Selectors */}
                            <div className="flex flex-wrap items-center gap-2">
                              {sl.assignedServantIds.map((sId, orderIdx) => (
                                <select
                                  key={orderIdx}
                                  value={sId}
                                  onChange={(e) =>
                                    handleManualServantChange(
                                      meeting.weekIndex,
                                      sl.slotIndex,
                                      orderIdx,
                                      e.target.value
                                    )
                                  }
                                  className="bg-stone-50 dark:bg-neutral-800 border border-stone-200 dark:border-neutral-700 rounded-lg text-xs font-bold py-2 px-4 text-stone-800 dark:text-neutral-200 focus:ring-1 focus:ring-amber-500"
                                >
                                  {servants.map((sv) => (
                                    <option key={sv.id} value={sv.id}>
                                      {sv.name}
                                    </option>
                                  ))}
                                </select>
                              ))}
                            </div>

                            {/* Lesson Title Input */}
                            <div className="print:hidden">
                              <Input
                                value={sl.lessonTitle}
                                onChange={(e) =>
                                  handleUpdateLessonTitle(
                                    meeting.weekIndex,
                                    sl.slotIndex,
                                    e.target.value
                                  )
                                }
                                placeholder={tx("lessonOrTopic")}
                                className="h-8 text-xs bg-stone-50 dark:bg-neutral-800/50 border-stone-200 dark:border-neutral-700 rounded-lg"
                              />
                            </div>
                            {sl.lessonTitle && (
                              <div className="hidden print:block text-[11px] font-semibold text-gray-700">
                                {tx("topicN", { title: sl.lessonTitle })}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Servants Management */}
        {activeTab === "servants" && (
          <div className="space-y-2">
            {/* Add Servant Card */}
            <Card className="rounded-2xl border-[#EBE9E0] dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold text-[#4A0012] dark:text-amber-300">
                  {tx("addAServant")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {tx("addServantsToScheduleThemBy")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddServant} className="flex flex-wrap gap-2 items-end">
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-bold text-stone-600 dark:text-neutral-400 mb-4">
                      {tx("servantSName")}
                    </label>
                    <Input
                      value={newServantName}
                      onChange={(e) => setNewServantName(e.target.value)}
                      placeholder={tx("eGJohn")}
                      className="rounded-xl text-xs h-8"
                    />
                  </div>
                  <div className="w-44">
                    <label className="block text-xs font-bold text-stone-600 dark:text-neutral-400 mb-4">
                      {tx("phoneOptional")}
                    </label>
                    <Input
                      value={newServantPhone}
                      onChange={(e) => setNewServantPhone(e.target.value)}
                      placeholder="012xxxxxxxx"
                      className="rounded-xl text-xs h-8 font-mono"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={!newServantName.trim()}
                    className="bg-[#4A0012] hover:bg-[#6B1124] text-white font-bold text-xs rounded-xl h-8 px-4 gap-4"
                  >
                    <Plus className="w-16 h-16" />
                    {tx("addServant")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Servants List with Constraint Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {servants.map((s) => (
                <Card key={s.id} className="rounded-2xl border-[#EBE9E0] dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm p-4 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold flex items-center justify-center text-xs">
                          {s.name.charAt(0)}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-stone-900 dark:text-white">
                            {s.name}
                          </h4>
                          {s.phone && (
                            <span className="text-[11px] text-stone-400 font-mono">
                              {s.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => handleRemoveServant(s.id)}
                        className="text-stone-400 hover:text-rose-600 p-4 transition"
                        title={tx("removeServant")}
                      >
                        <Trash2 className="w-16 h-16" />
                      </button>
                    </div>

                    {/* Constraint: Restrict slot */}
                    <div className="pt-8 border-t border-stone-100 dark:border-neutral-800 space-y-4">
                      <span className="text-[11px] font-bold text-stone-500 dark:text-neutral-400 block">
                        {tx("conditions")}
                      </span>
                      <div className="flex flex-wrap gap-6">
                        {slots.map((sl) => {
                          const isRestricted = s.restrictedSlots.includes(sl.slotIndex);
                          return (
                            <button
                              key={sl.slotIndex}
                              type="button"
                              onClick={() => handleToggleSlotRestriction(s.id, sl.slotIndex)}
                              className={cn(
                                "px-6 py-4 rounded-lg text-[10px] font-bold border transition",
                                isRestricted
                                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300"
                                  : "bg-stone-50 dark:bg-neutral-800 text-stone-600 dark:text-neutral-300 border-stone-200 dark:border-neutral-700 hover:bg-stone-100"
                              )}
                            >
                              {isRestricted ? `✕ ${tx("notFor", { part: sl.defaultTitle })}` : `✓ ${tx("availableFor", { part: sl.defaultTitle })}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Settings */}
        {activeTab === "settings" && (
          <Card className="rounded-2xl border-[#EBE9E0] dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm p-4 space-y-2 max-w-2xl">
            <h3 className="text-base font-bold text-[#4A0012] dark:text-amber-400">
              {tx("meetingTimeAndRules")}
            </h3>

            <div className="space-y-2 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-neutral-300 mb-4">
                  {tx("classOrMeetingName")}
                </label>
                <Input
                  value={meetingName}
                  onChange={(e) => setMeetingName(e.target.value)}
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-neutral-300 mb-4">
                    {tx("startDate")}
                  </label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-neutral-300 mb-4">
                    {tx("weeklyMeetingDay")}
                  </label>
                  <select
                    value={meetingDayOfWeek}
                    onChange={(e) => setMeetingDayOfWeek(Number(e.target.value))}
                    className="w-full bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-700 rounded-xl text-xs p-4 font-bold"
                  >
                    <option value={6}>{tx("saturday")}</option>
                    <option value={0}>{tx("sunday")}</option>
                    <option value={1}>{tx("monday")}</option>
                    <option value={2}>{tx("tuesday")}</option>
                    <option value={3}>{tx("wednesday")}</option>
                    <option value={4}>{tx("thursday")}</option>
                    <option value={5}>{tx("friday")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-neutral-300 mb-4">
                    {tx("numberOfWeeks")}
                  </label>
                  <Input
                    type="number"
                    min={4}
                    max={52}
                    value={numberOfWeeks}
                    onChange={(e) => setNumberOfWeeks(Number(e.target.value))}
                    className="rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-neutral-300 mb-4">
                    {tx("minimumGapBetweenAServantS")}
                  </label>
                  <select
                    value={minSpacingWeeks}
                    onChange={(e) => setMinSpacingWeeks(Number(e.target.value))}
                    className="w-full bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-700 rounded-xl text-xs p-4 font-bold"
                  >
                    <option value={2}>{tx("atLeastTwoWeeksOnceEvery")}</option>
                    <option value={3}>{tx("atLeastThreeWeeksOnceEvery")}</option>
                    <option value={1}>{tx("oneWeekNotTwiceInThe")}</option>
                  </select>
                </div>
              </div>
            </div>

            <Button
              onClick={handleGenerate}
              className="w-full bg-[#4A0012] hover:bg-[#6B1124] text-white font-bold text-xs rounded-xl py-4 mt-4"
            >
              {tx("saveAndRecreateTheSchedule")}
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}
