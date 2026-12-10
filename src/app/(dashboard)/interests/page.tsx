"use client";

import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Loader2,
  Trash2,
} from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { isInteractive, moveId, useDragReorder } from "@/lib/use-drag-reorder";
import type { AdminInterest, AdminInterestCategory } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Select values must be strings; these stand in for "no category" / "all".
const NONE = "__none__";
const ALL = "__all__";

export default function InterestsPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<string>(NONE);
  const [filter, setFilter] = useState<string>(ALL);
  const queryClient = useQueryClient();

  const { data: interests, isLoading } = useQuery({
    queryKey: ["interests"],
    queryFn: () => api.get<AdminInterest[]>("/admin/interests"),
  });

  const { data: categories } = useQuery({
    queryKey: ["interest-categories"],
    queryFn: () =>
      api.get<AdminInterestCategory[]>("/admin/interest-categories"),
  });

  const categoryName = (id: string | null) =>
    id === null || id === NONE
      ? "No category"
      : (categories?.find((c) => c.id === id)?.nameEn ?? "Unknown");

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["interests"] });
    // Item counts on the categories page change too.
    void queryClient.invalidateQueries({ queryKey: ["interest-categories"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.post("/admin/interests", {
        name: name.trim(),
        // Required: users browse interests by category. Type is gone.
        categoryId,
      }),
    onSuccess: () => {
      toast.success("Interest added");
      invalidate();
      setDialogOpen(false);
      setName("");
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Failed to add");
    },
  });

  const moveMutation = useMutation({
    mutationFn: ({
      id,
      categoryId,
    }: {
      id: string;
      categoryId: string | null;
    }) => api.patch(`/admin/interests/${id}`, { categoryId }),
    onSuccess: () => {
      toast.success("Category changed");
      invalidate();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Update failed");
    },
  });

  // --- Reordering inside one category: update the screen at once, then save;
  // roll back (reload) on error.
  const reorderMutation = useMutation({
    mutationFn: ({ categoryId, ids }: { categoryId: string; ids: string[] }) =>
      api.put("/admin/interests/reorder", { categoryId, ids }),
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : "Couldn't save the order",
      );
      void queryClient.invalidateQueries({ queryKey: ["interests"] });
    },
  });

  const byOrder = (a: AdminInterest, b: AdminInterest) =>
    a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

  function moveInterest(categoryId: string, fromId: string, toId: string) {
    const ids = moveId(
      (interests ?? [])
        .filter((i) => i.categoryId === categoryId)
        .sort(byOrder)
        .map((i) => i.id),
      fromId,
      toId,
    );
    const position = new Map(ids.map((id, index) => [id, index]));
    queryClient.setQueryData<AdminInterest[]>(["interests"], (old) =>
      old?.map((i) =>
        position.has(i.id) ? { ...i, sortOrder: position.get(i.id)! } : i,
      ),
    );
    reorderMutation.mutate({ categoryId, ids });
  }

  // `group` is the category id, so a drag can't drop into another category.
  const drag = useDragReorder(moveInterest);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/interests/${id}`),
    onSuccess: () => {
      toast.success("Interest deleted");
      invalidate();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Delete failed");
    },
  });

  function confirmDelete(interest: AdminInterest) {
    const impact =
      interest.userCount > 0
        ? ` It is currently selected by ${interest.userCount} profile${interest.userCount === 1 ? "" : "s"} — deleting it removes it from all of them.`
        : "";
    if (window.confirm(`Delete "${interest.name}"?${impact}`)) {
      deleteMutation.mutate(interest.id);
    }
  }

  function openCreate() {
    // Pre-select the category being viewed, so adding items to one is quick.
    setCategoryId(filter === ALL ? NONE : filter);
    setDialogOpen(true);
  }

  const visible = (interests ?? []).filter((interest) =>
    filter === ALL
      ? true
      : filter === NONE
        ? interest.categoryId === null
        : interest.categoryId === filter,
  );

  // Same order as the Interest Categories page (sort order, then name), so
  // dragging a category there moves its group here.
  const orderedCategories = [...(categories ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn),
  );

  // One group per category, then the uncategorized items last. Inside a
  // category, items follow the order the admin dragged them into — the same
  // order the app receives.
  const groups = [
    ...orderedCategories.map((category) => ({
      id: category.id,
      title: category.nameEn + (category.active ? "" : " (inactive)"),
      items: visible.filter((i) => i.categoryId === category.id).sort(byOrder),
    })),
    {
      id: NONE,
      title: "No category",
      items: visible.filter((i) => i.categoryId === null).sort(byOrder),
    },
  ].filter((group) => group.items.length > 0);

  const categorySelectItems = (
    <>
      <SelectItem value={NONE}>
        No category (shown under &ldquo;Other&rdquo;)
      </SelectItem>
      {orderedCategories.map((category) => (
        <SelectItem key={category.id} value={category.id}>
          {category.nameEn}
          {!category.active && " (inactive)"}
        </SelectItem>
      ))}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Interests</h1>
          <p className="text-sm text-muted-foreground">
            The items users pick under &ldquo;What are you into&rdquo;. Manage
            the groups on Interest Categories.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(v) => v && setFilter(v)}>
            <SelectTrigger size="sm" className="w-48">
              <SelectValue>
                {(v: string) =>
                  v === ALL ? "All categories" : categoryName(v)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {categorySelectItems}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={openCreate}>
            New interest
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Profiles</TableHead>
              <TableHead className="w-28" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-sm text-muted-foreground"
                >
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {!isLoading && visible.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-sm text-muted-foreground"
                >
                  No interests here yet.
                </TableCell>
              </TableRow>
            )}
            {groups.map((group) => (
              <Fragment key={group.id}>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell
                    colSpan={5}
                    className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    {group.title} · {group.items.length}
                  </TableCell>
                </TableRow>
                {group.items.map((interest, index) => {
                  const canOrder = group.id !== NONE;
                  const prev = group.items[index - 1];
                  const next = group.items[index + 1];
                  const itemDrag = canOrder
                    ? drag.itemProps(group.id, interest.id)
                    : null;
                  return (
                    <TableRow
                      key={interest.id}
                      draggable={canOrder}
                      onDragStart={
                        itemDrag
                          ? (e) => {
                              // Don't hijack the category dropdown or buttons.
                              if (isInteractive(e.target)) {
                                e.preventDefault();
                                return;
                              }
                              itemDrag.onDragStart(e);
                            }
                          : undefined
                      }
                      onDragOver={itemDrag?.onDragOver}
                      onDrop={itemDrag?.onDrop}
                      onDragEnd={itemDrag?.onDragEnd}
                      className={cn(
                        drag.isDragging(interest.id) && "opacity-40",
                        drag.isOver(interest.id) && "bg-primary/10",
                      )}
                    >
                      <TableCell
                        className={cn(
                          "text-muted-foreground",
                          canOrder && "cursor-grab active:cursor-grabbing",
                        )}
                      >
                        {canOrder && (
                          <GripVertical
                            className="size-4"
                            aria-label="Drag to reorder"
                          />
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        {interest.name}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={interest.categoryId ?? NONE}
                          onValueChange={(v) =>
                            v &&
                            v !== (interest.categoryId ?? NONE) &&
                            moveMutation.mutate({
                              id: interest.id,
                              categoryId: v === NONE ? null : v,
                            })
                          }
                          disabled={moveMutation.isPending}
                        >
                          <SelectTrigger size="sm" className="w-48">
                            <SelectValue>
                              {(v: string) => categoryName(v)}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{categorySelectItems}</SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">
                        {interest.userCount}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {canOrder && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-7"
                                disabled={!prev || reorderMutation.isPending}
                                onClick={() =>
                                  prev &&
                                  moveInterest(group.id, interest.id, prev.id)
                                }
                                title="Move up"
                                aria-label={`Move ${interest.name} up`}
                              >
                                <ChevronUp className="size-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-7"
                                disabled={!next || reorderMutation.isPending}
                                onClick={() =>
                                  next &&
                                  moveInterest(group.id, interest.id, next.id)
                                }
                                title="Move down"
                                aria-label={`Move ${interest.name} down`}
                              >
                                <ChevronDown className="size-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            disabled={deleteMutation.isPending}
                            onClick={() => confirmDelete(interest)}
                            title="Delete"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New interest</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="interest-name">Name</Label>
              <Input
                id="interest-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mizo food"
                autoFocus
                required
                maxLength={50}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="interest-category">Category</Label>
              <Select
                value={categoryId}
                onValueChange={(v) => v && setCategoryId(v)}
              >
                <SelectTrigger id="interest-category" className="w-full">
                  <SelectValue>{(v: string) => categoryName(v)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {orderedCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.nameEn}
                      {!category.active && " (inactive)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Users pick interests by category, so every new item needs one.
                New items go at the end of the category — drag to move them. The
                same name (like &ldquo;Other&rdquo;) can be used in different
                categories.
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  !name.trim() ||
                  categoryId === NONE ||
                  createMutation.isPending
                }
              >
                {createMutation.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Add
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
