"use client";
import PageHeader from "@/components/shell/PageHeader";
import TodayPage from "@/components/shell/TodayPage";
import { PageShell } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import React, { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  BookOpen,
  Scroll,
  Flame,
  Crown,
  Heart
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getMonthCalendarDays,
  get5YearsMajorFeasts,
  CalendarDayInfo,
  FeastType,
} from "@/lib/coptic-calendar-5years";
import { cn } from "@/lib/utils";
import { egyptIsoDate } from "@/lib/egypt-date";
import { egyptToday } from "@/lib/egypt-date";
import { useModalA11y } from "@/lib/use-modal-a11y";

const YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

function CopticCalendar() {
  const tx = useTranslations("CalendarUi");
  const ar = useLocale() === "ar";
  const monthName = (m: number) => new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { month: "long" }).format(new Date(2026, m, 1));
  const weekday = (d: { dayOfWeekAr: string; dayOfWeekEn: string }) => (ar ? d.dayOfWeekAr : d.dayOfWeekEn);
  const copticMonth = (d: { copticDate: { monthNameAr: string; monthNameEn: string } }) => (ar ? d.copticDate.monthNameAr : d.copticDate.monthNameEn);
  const [selectedYear, setSelectedYear] = useState<number>(() => egyptToday().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => egyptToday().getMonth() + 1);
  const [viewMode, setViewMode] = useState<"monthly" | "timeline">("monthly");
  const [activeDay, setActiveDay] = useState<CalendarDayInfo | null>(null);
  const dayDialogRef = useModalA11y(() => setActiveDay(null), tx("dayDetails"));

  // Month days
  const monthDays = useMemo(() => {
    return getMonthCalendarDays(selectedYear, selectedMonth);
  }, [selectedYear, selectedMonth]);

  // 5 Years Timeline
  const fiveYearsFeasts = useMemo(() => {
    return get5YearsMajorFeasts(2025, 2030);
  }, []);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      if (selectedYear > 2025) {
        setSelectedYear((y) => y - 1);
        setSelectedMonth(12);
      }
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      if (selectedYear < 2030) {
        setSelectedYear((y) => y + 1);
        setSelectedMonth(1);
      }
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const getFeastBadge = (type: FeastType) => {
    switch (type) {
      case "major_lord":
        return <Badge className="bg-primary text-primary-foreground font-bold text-xs"><Crown className="size-5 me-1 inline" /> {tx("majorFeastOfTheLord")}</Badge>;
      case "minor_lord":
        return <Badge className="bg-primary text-primary-foreground font-bold text-xs"><Sparkles className="size-5 me-1 inline" /> {tx("minorFeastOfTheLord")}</Badge>;
      case "virgin_mary":
        return <Badge className="bg-primary text-primary-foreground font-bold text-xs"><Heart className="size-5 me-1 inline" /> {tx("feastOfTheTheotokos")}</Badge>;
      case "fast":
        return <Badge className="bg-primary text-primary-foreground font-bold text-xs"><Flame className="size-5 me-1 inline" /> {tx("holyFast")}</Badge>;
      default:
        return null;
    }
  };

  return (
    <div>
      <PageHeader title={tx("copticOrthodoxCalendar")} subtitle={tx("feastsFastsAndRitesFor2025")}>
        <PillTabs
          size="sm"
          label={tx("copticOrthodoxCalendar")}
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: "monthly", label: tx("monthView") },
            { value: "timeline", label: tx("feastsOf5Years") },
          ]}
        />
      </PageHeader>

      <PageShell className="space-y-4">
        {/* Quick Year Selector Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label={tx("year")} className="scrollbar-none -mx-3 flex max-w-[calc(100%+1.5rem)] items-center gap-2 overflow-x-auto px-3 py-1">
            {YEARS.map((yr) => (
              <button
                key={yr}
                type="button"
                aria-pressed={selectedYear === yr}
                onClick={() => setSelectedYear(yr)}
                className={cn(
                  "min-h-11 shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-sm font-black transition border",
                  selectedYear === yr
                    ? "bg-primary text-primary-foreground border-transparent shadow-sm"
                    : "bg-card text-foreground border-border hover:bg-muted"
                )}
              >
                {yr} <span className="text-xs opacity-75 font-medium">({tx("am", { year: yr - 284 })})</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/synaxarium"
              className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-primary-readable transition-colors hover:bg-muted"
            >
              <Scroll className="size-5" />
              <span>{tx("synaxarium")}</span>
            </Link>
            <Link
              href="/readings"
              className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-primary-readable transition-colors hover:bg-muted"
            >
              <BookOpen className="size-5" />
              <span>{tx("katameros")}</span>
            </Link>
          </div>
        </div>

        {viewMode === "monthly" ? (
          <div className="space-y-2">
            {/* Month Header Controller */}
            <Card className="rounded-2xl border-border bg-card shadow-sm">
              <CardContent className="p-2 flex items-center justify-between">
                <Button
                  variant="outline"
                  onClick={handlePrevMonth}
                  aria-label={tx("previousMonth")}
                  className="min-h-11 min-w-11 shrink-0 rounded-xl border-border"
                >
                  <ChevronRight className="ltr:rotate-180 size-5 sm:me-4" />
                  <span className="hidden sm:inline">{tx("previousMonth")}</span>
                </Button>

                <div className="text-center">
                  <h2 className="text-xl font-black text-primary-readable">
                    {monthName(selectedMonth - 1)} {selectedYear}
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium mt-2">
                    {tx("monthOfYear", { n: selectedMonth })}
                  </p>
                </div>

                <Button
                  variant="outline"
                  onClick={handleNextMonth}
                  aria-label={tx("nextMonth")}
                  className="min-h-11 min-w-11 shrink-0 rounded-xl border-border"
                >
                  <span className="hidden sm:inline">{tx("nextMonth")}</span>
                  <ChevronLeft className="ltr:rotate-180 size-5 sm:ms-4" />
                </Button>
              </CardContent>
            </Card>

            {/* Days Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {monthDays.map((day) => {
                const isToday = egyptIsoDate() === day.dateStr;
                return (
                  <div
                    key={day.dateStr}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveDay(day)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      setActiveDay(day);
                    }}
                    className={cn(
                      "p-2 rounded-2xl border transition cursor-pointer flex flex-col justify-between min-h-32",
                      isToday
                        ? "border-primary bg-primary/10 shadow-sm ring-2 ring-ring"
                        : "bg-card border-border hover:border-primary/30 hover:shadow-sm"
                    )}
                  >
                    <div>
                      {/* Top Date Row */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xl font-black text-foreground font-mono">
                            {day.gregorianDate.getDate()}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            {weekday(day)}
                          </span>
                        </div>

                        {/* Coptic Date Badge */}
                        <Badge
                          variant="secondary"
                          className="bg-primary/10 text-primary-readable font-bold text-xs rounded-lg px-2"
                        >
                          {day.copticDate.day} {copticMonth(day)}
                        </Badge>
                      </div>

                      {/* Title & Feast */}
                      <h3 className="text-xs font-bold text-foreground line-clamp-2 leading-relaxed">
                        <span lang="ar">{day.titleAr}</span>
                      </h3>
                    </div>

                    {/* Footer Info */}
                    <div className="mt-2 pt-2 border-t border-border flex items-center justify-between text-xs">
                      {/* Liturgical Tune */}
                      <span className={cn(
                        "px-2 py-1 rounded-md font-bold text-xs",
                        day.tune === "joyful" && "bg-primary/10 text-primary-readable",
                        day.tune === "lent" && "bg-primary/10 text-primary-readable",
                        day.tune === "shaanine" && "bg-success/10 text-success",
                        day.tune === "kiahk" && "bg-primary/10 text-primary-readable",
                        day.tune === "mourning" && "bg-card text-foreground",
                        day.tune === "annual" && "bg-muted text-foreground"
                      )}>
                        {tx(`tunes.${day.tune}`)}
                      </span>

                      {/* Fasting indicator */}
                      {day.isFastingDay ? (
                        <span className="flex items-center gap-1 text-primary-readable font-semibold text-xs">
                          <Flame className="size-5 text-primary-readable" />
                          {day.canEatFish ? tx("fishAllowed") : tx("strictFast")}
                        </span>
                      ) : day.isNonFastingPeriod ? (
                        <span className="text-primary-readable font-bold text-xs">
                          {tx("noFastHolyFifty")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">{tx("noFast")}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* 5-Year Major Feasts Timeline */
          <div className="space-y-2">
            {fiveYearsFeasts.map((yearGroup) => (
              <Card key={yearGroup.year} className="rounded-2xl border-border bg-card overflow-hidden shadow-sm">
                <CardHeader className="bg-primary/10 border-b border-border py-2 px-2">
                  <CardTitle className="text-lg font-black text-primary-readable flex items-center gap-8">
                    <Crown className="size-6 text-primary-readable" />
                    {tx("feastsOfYear", { year: yearGroup.year, am: yearGroup.year - 284 })}
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-0 divide-y divide-border">
                  {yearGroup.events.map((evt, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveDay(evt)}
                      className="p-2 hover:bg-muted transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-12 text-center shrink-0">
                          <span className="block text-base font-black text-foreground font-mono">
                            {evt.gregorianDate.getDate()}
                          </span>
                          <span className="block text-xs font-bold text-muted-foreground">
                            {monthName(evt.gregorianDate.getMonth())}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <h4 className="text-sm font-bold text-foreground">
                              <span lang="ar">{evt.titleAr}</span>
                            </h4>
                            {getFeastBadge(evt.feastType)}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {weekday(evt)} • {evt.copticDate.day} {copticMonth(evt)} ({tx("am", { year: evt.copticDate.year })}) • {tx("rite", { tune: tx(`tunes.${evt.tune}`) })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {evt.isFastingDay && (
                          <Badge variant="outline" className="border-primary/30 text-primary-readable text-xs">
                            {evt.fastingNoteAr || tx("fast")}
                          </Badge>
                        )}
                        <ChevronLeft className="ltr:rotate-180 size-5 text-muted-foreground" />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Day Details Modal */}
        {activeDay && (
          <div ref={dayDialogRef} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card rounded-2xl max-w-md w-full p-4 border border-border shadow-sm space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <Badge className="bg-primary text-primary-foreground font-bold mb-4">
                    {weekday(activeDay)} {activeDay.gregorianDate.getDate()} {monthName(activeDay.gregorianDate.getMonth())} {activeDay.gregorianDate.getFullYear()}
                  </Badge>
                  <h3 className="text-lg font-black text-primary-readable mt-4">
                    <span lang="ar">{activeDay.titleAr}</span>
                  </h3>
                  <p className="text-xs font-bold text-muted-foreground">
                    {activeDay.copticDate.day} {copticMonth(activeDay)} {tx("am", { year: activeDay.copticDate.year })}
                  </p>
                </div>
                <button
                  onClick={() => setActiveDay(null)}
                  className="p-4 rounded-lg text-muted-foreground hover:text-foreground"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 py-2 border-y border-border text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium">{tx("rite")}</span>
                  <span className="font-bold text-primary-readable">{tx("rite", { tune: tx(`tunes.${activeDay.tune}`) })}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium">{tx("fasting")}</span>
                  <span className="font-bold">
                    {activeDay.isFastingDay ? (
                      <span className="text-primary-readable">{activeDay.fastingNoteAr || tx("holyFast")}</span>
                    ) : activeDay.isNonFastingPeriod ? (
                      <span className="text-primary-readable">{tx("joyfulNoFastingHolyFiftyDays")}</span>
                    ) : (
                      <span className="text-success">{tx("regularNonFastingDay")}</span>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium">{tx("season")}</span>
                  <span className="font-bold text-foreground">{activeDay.seasonAr}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link
                  href={activeDay.synaxariumUrl}
                  className="w-full py-2 px-2 text-center text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition flex items-center justify-center gap-2"
                >
                  <Scroll className="size-5" />
                  <span>{tx("todaySSynaxarium")}</span>
                </Link>
                <Link
                  href={activeDay.readingsUrl}
                  className="w-full py-2 px-2 text-center text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition flex items-center justify-center gap-2"
                >
                  <BookOpen className="size-5" />
                  <span>{tx("todaySKatameros")}</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </PageShell>
    </div>
  );
}

export default function CopticCalendarPage() {
  const t = useTranslations("CalendarUi");
  return (
    <TodayPage title={t("copticOrthodoxCalendar")} variant="cards">
      <CopticCalendar />
    </TodayPage>
  );
}
