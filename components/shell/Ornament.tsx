import { cn } from "@/lib/utils";

/** A small cross between two fading lines, under the title of a chapter. Decorative. */
export default function Ornament({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center justify-center gap-3 text-primary-readable", className)}>
      <span className="h-px w-16 bg-gradient-to-r from-transparent to-current opacity-60 sm:w-24" />
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor">
        <path d="M12 0 14.5 3 13.2 4.800V10.800H19.200L21 9.5 24 12 21 14.5 19.2 13.2H13.2V19.200L14.5 21 12 24 9.5 21 10.8 19.200V13.2H4.800L3 14.5 0 12 3 9.5 4.8 10.800H10.800V4.800L9.5 3Z" />
      </svg>
      <span className="h-px w-16 bg-gradient-to-l from-transparent to-current opacity-60 sm:w-24" />
    </div>
  );
}
