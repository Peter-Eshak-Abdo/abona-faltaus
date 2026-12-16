"use client"
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion"
import type { Group } from "@/types/quiz"

interface GroupsSectionProps {
  groups: Group[]
  handleDeleteGroup: (groupId: string, groupName: string) => void
}

export function GroupsSection({ groups, handleDeleteGroup }: GroupsSectionProps) {
  const tx = useTranslations("ExamUi");
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
      <AnimatePresence>
        {groups.map((group) => (
          <motion.div
            layout
            key={group.id}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0, filter: "blur(5px)" }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="relative group bg-card border border-border rounded-xl p-2 flex flex-col items-center gap-4 shadow-sm "
          >
            {/* زر الحذف الفردي */}
            <button
              onClick={() => handleDeleteGroup(group.id, group.group_name)}
              className="absolute start-2 top-2 grid size-11 place-items-center bg-danger/10 text-danger hover:bg-destructive hover:text-destructive-foreground rounded-full transition-colors z-10"
              title={tx("removeTeam")}
              aria-label={tx("removeTeam")}
            >
              <Trash2 aria-hidden className="size-4" />
            </button>

            {/* صورة الفريق */}
            <div className="size-24 rounded-full overflow-hidden border-2 border-border">
              {group.saint_image ? (
                <Image src={group.saint_image} alt={group.group_name} width={96} height={96} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-card flex items-center justify-center text-xs">👤</div>
              )}
            </div>

            {/* بيانات الفريق */}
            <div className="text-center w-full">
              <h3 className="text-lg font-bold text-foreground truncate">{group.group_name}</h3>
              <p className="text-sm text-success font-medium my-1">{tx("membersN", { count: group.members?.length || 0 })}</p>

              {/* قائمة الأعضاء */}
              <div className="flex flex-wrap gap-2 justify-center bg-muted rounded-lg p-2 overflow-y-auto custom-scrollbar">
                {group.members?.map((name: string, index: number) => (
                  <span key={index} className="bg-card px-2 py-1 rounded-md text-sm text-foreground">
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
