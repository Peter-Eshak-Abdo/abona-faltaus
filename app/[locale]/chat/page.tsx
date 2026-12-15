"use client";
import React, { useState } from "react";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { Sparkles, MessageSquare } from "lucide-react";
import IconGeneratorClient from "@/components/icon-generator/IconGeneratorClient";
import { useTranslations } from "next-intl";

function ChatLoading() {
  const t = useTranslations("Chat");
  return <div role="status" className="flex items-center justify-center h-screen text-muted-foreground animate-pulse">{t("loading")}</div>;
}

const ChatBot = dynamic(() => import('@/components/ChatBot'), {
  ssr: false,
  loading: () => <ChatLoading />
});

export default function ChatPage() {
  const t = useTranslations('AI');
  const [activeTab, setActiveTab] = useState<"chat" | "icons">("chat");

  return (
    <div data-page-main className="h-dvh w-full flex flex-col p-0 md:p-2 bg-neutral-950 text-neutral-100">
      {/* Top Switcher Bar: Chat vs Icon Generator */}
      <div className="bg-neutral-900 border-b border-neutral-800 px-2 py-2 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("chat")}
            className={`px-0.5 py-0.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 ${
              activeTab === "chat"
                ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-500/20"
                : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 hover:text-white"
            }`}
          >
            <MessageSquare size={16} />
            <span>{t('chatTitle')}</span>
          </button>

          <button
            onClick={() => setActiveTab("icons")}
            className={`px-0.5 py-0.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 ${
              activeTab === "icons"
                ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-500/20"
                : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 hover:text-white"
            }`}
          >
            <Sparkles size={16} />
            <span>{t('iconsTitle')}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 w-full h-full shadow-2xl overflow-hidden md:rounded-b-2xl border border-t-0 border-neutral-800">
        {activeTab === "chat" ? (
          <Suspense fallback={<div className="flex items-center justify-center h-full">{t('loadingChat')}</div>}>
            <ChatBot />
          </Suspense>
        ) : (
          <div className="h-full overflow-y-auto bg-neutral-950">
            <IconGeneratorClient />
          </div>
        )}
      </div>
    </div>
  );
}
