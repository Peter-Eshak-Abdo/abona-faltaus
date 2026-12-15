"use client"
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
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-4">
      <AnimatePresence>
        {groups.map((group) => (
          <motion.div
            layout
            key={group.id}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0, filter: "blur(5px)" }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="relative group bg-slate-800/80 border border-white/10 rounded-xl p-2 flex flex-col items-center gap-4 shadow-lg hover:bg-slate-700 transition-colors"
          >
            {/* زر الحذف الفردي */}
            <button
              onClick={() => handleDeleteGroup(group.id, group.group_name)}
              className="w-12 h-12 absolute top-4 left-4 p-4 bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white rounded-md opacity-0 group-hover:opacity-100 transition-all z-10"
              title={tx("removeTeam")}
            >
              <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 5 30">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>

            {/* صورة الفريق */}
            <div className="w-28 h-40 rounded-full overflow-hidden border-2 border-slate-600">
              {group.saint_image ? (
                <Image src={group.saint_image} alt={group.group_name} width={96} height={96} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-slate-700 flex items-center justify-center text-xs">👤</div>
              )}
            </div>

            {/* بيانات الفريق */}
            <div className="text-center w-full">
              <h3 className="text-2xl font-bold text-white truncate">{group.group_name}</h3>
              <p className="text-xm text-green-400 font-medium m-2">{tx("membersN", { count: group.members?.length || 0 })}</p>

              {/* قائمة الأعضاء */}
              <div className="flex flex-wrap gap-2 justify-center bg-black/20 rounded-lg p-2 overflow-y-auto custom-scrollbar">
                {group.members?.map((name: string, index: number) => (
                  <span key={index} className="bg-white/10 p-2 rounded text-xm text-slate-300">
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
