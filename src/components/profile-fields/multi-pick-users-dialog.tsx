"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { MultiPickUsersResponse } from "@/lib/types";

/**
 * Shown when switching a question to single-choice is refused: lists who holds
 * several answers so an admin can open each user and pick one.
 */
export function MultiPickUsersDialog({
  fieldId,
  fieldLabel,
  onOpenChange,
  onOpenUser,
}: {
  fieldId: string | null;
  fieldLabel: string;
  onOpenChange: (open: boolean) => void;
  onOpenUser: (userId: string) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["profile-fields", "multi-pick-users", fieldId],
    queryFn: () =>
      api.get<MultiPickUsersResponse>(`/admin/profile-fields/${fieldId}/multi-pick-users`),
    enabled: !!fieldId,
  });

  return (
    <Dialog open={!!fieldId} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Users with several answers</DialogTitle>
          <DialogDescription>
            “{fieldLabel}” can&apos;t become single-choice until each of these users keeps just one
            answer. Open a user, edit their profile answers, then try again.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : (
          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            <p className="text-xs text-muted-foreground">
              {data.total} user{data.total === 1 ? "" : "s"}
              {data.total > data.users.length ? ` (showing ${data.users.length})` : ""}
            </p>
            {data.users.map((user) => (
              <div
                key={user.userId}
                className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">{user.name ?? "Unnamed"}</p>
                  <p className="font-mono text-xs text-muted-foreground">{user.phoneNumber}</p>
                  <p className="mt-1 text-xs">
                    {user.picks.map((p) => (p.labelMz ? `${p.labelEn} · ${p.labelMz}` : p.labelEn)).join(", ")}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => onOpenUser(user.userId)}>
                  Open
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
