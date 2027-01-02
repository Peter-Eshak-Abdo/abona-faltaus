"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SortableItem {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Controls at the end of the row. */
  children?: ReactNode;
}

const move = "grid size-11 shrink-0 place-items-center rounded-full text-foreground hover:bg-muted disabled:opacity-30";

function Row({ item, index, count, onMove }: { item: SortableItem; index: number; count: number; onMove: (to: number) => void }) {
  const t = useTranslations("Customize");
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      data-item={item.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card px-1 py-1 text-card-foreground", isDragging && "relative z-10 shadow-lg")}
    >
      <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} aria-label={t("drag", { name: item.label })} className={cn(move, "cursor-grab touch-none text-muted-foreground active:cursor-grabbing")}>
        <GripVertical aria-hidden className="size-5" />
      </button>
      {item.icon && <span className="nav-icon grid shrink-0 place-items-center text-primary-readable [&_svg]:size-5">{item.icon}</span>}
      <span className="min-w-20 flex-1 px-1 text-sm font-bold">{item.label}</span>
      <span className="flex items-center">
        <button type="button" className={move} disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={t("up", { name: item.label })}>
          <ArrowUp aria-hidden className="size-4" />
        </button>
        <button type="button" className={move} disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label={t("down", { name: item.label })}>
          <ArrowDown aria-hidden className="size-4" />
        </button>
        {item.children}
      </span>
    </li>
  );
}

/** A list whose rows are moved by dragging the handle (mouse, touch, keyboard) or with the arrows. */
export default function SortableList({ label, items, onMove }: { label: string; items: readonly SortableItem[]; onMove: (id: string, to: number) => void }) {
  const t = useTranslations("Customize");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const name = (id: unknown) => items.find((i) => i.id === id)?.label ?? "";
  const place = (id: unknown) => items.findIndex((i) => i.id === id) + 1;
  const done = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(String(active.id), items.findIndex((i) => i.id === over.id));
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={done}
      accessibility={{
        screenReaderInstructions: { draggable: t("dragHelp") },
        announcements: {
          onDragStart: ({ active }) => t("picked", { name: name(active.id) }),
          onDragOver: ({ active, over }) => (over ? t("movedTo", { name: name(active.id), n: place(over.id) }) : undefined),
          onDragEnd: ({ active, over }) => t("movedTo", { name: name(active.id), n: place(over?.id ?? active.id) }),
          onDragCancel: ({ active }) => t("cancelled", { name: name(active.id) }),
        },
      }}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul aria-label={label} className="grid gap-2">
          {items.map((item, index) => (
            <Row key={item.id} item={item} index={index} count={items.length} onMove={(to) => onMove(item.id, to)} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
