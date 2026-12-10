import { useState, type DragEvent } from "react";

/** True when a drag started on a control (button, switch, input) — not the row itself. */
export function isInteractive(target: EventTarget): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("button, input, [role=switch], a") !== null
  );
}

/** `ids` with `fromId` moved to where `toId` is. */
export function moveId(ids: string[], fromId: string, toId: string): string[] {
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from === -1 || to === -1 || from === to) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, fromId);
  return next;
}

// ---------------------------------------------------------------------------
// Drag-and-drop (native HTML5, within one list)
// ---------------------------------------------------------------------------

/**
 * Tracks one drag inside one list (a section's questions, or one question's
 * options). `group` keeps a drag from dropping into a different list.
 */
export function useDragReorder(onReorder: (group: string, fromId: string, toId: string) => void) {
  const [dragging, setDragging] = useState<{ group: string; id: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const itemProps = (group: string, id: string) => ({
    onDragStart: (e: DragEvent) => {
      e.stopPropagation();
      e.dataTransfer.effectAllowed = "move";
      // Firefox needs data set to start a drag.
      e.dataTransfer.setData("text/plain", id);
      setDragging({ group, id });
    },
    onDragOver: (e: DragEvent) => {
      if (!dragging || dragging.group !== group) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      if (over !== id) setOver(id);
    },
    onDrop: (e: DragEvent) => {
      if (!dragging || dragging.group !== group) return;
      e.preventDefault();
      e.stopPropagation();
      if (dragging.id !== id) onReorder(group, dragging.id, id);
      setDragging(null);
      setOver(null);
    },
    onDragEnd: () => {
      setDragging(null);
      setOver(null);
    },
  });

  return {
    itemProps,
    isDragging: (id: string) => dragging?.id === id,
    isOver: (id: string) => over === id && dragging?.id !== id,
  };
}
