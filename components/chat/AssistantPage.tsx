"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { MessageSquare, Palette } from "lucide-react";
import PageSkeleton from "@/components/loading/PageSkeleton";
import PillTabs from "@/components/shell/PillTabs";

// Both need the browser (session, saved conversation, saved icons): the skeleton stands in until they are ready.
const ChatBot = dynamic<{ tabs: ReactNode }>(() => import("@/components/ChatBot"), { ssr: false, loading: () => <PageSkeleton variant="chat" width="md" /> });
const IconStudio = dynamic<{ tabs: ReactNode }>(() => import("@/components/icon-generator/IconStudio"), { ssr: false, loading: () => <PageSkeleton variant="studio" width="xl" /> });

/** /chat and /icon-generator: one page with two modes, so moving between them keeps the same header. */
export default function AssistantPage({ initialMode }: { initialMode: "chat" | "icons" }) {
  const t = useTranslations("AI");
  const [mode, setMode] = useState(initialMode);
  const tabs = (
    <PillTabs
      stretch
      className="sm:w-fit"
      label={t("modes")}
      value={mode}
      onChange={setMode}
      options={[
        { value: "chat", label: t("chatTitle"), icon: <MessageSquare aria-hidden /> },
        { value: "icons", label: t("iconsTitle"), icon: <Palette aria-hidden /> },
      ]}
    />
  );
  return mode === "chat" ? <ChatBot tabs={tabs} /> : <IconStudio tabs={tabs} />;
}
