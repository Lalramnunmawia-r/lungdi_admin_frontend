"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api-client";

const CONFIRM_WORD = "DELETE";

interface DeleteAccountDialogProps {
  userId: string;
  userName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

/**
 * Irreversible erase (DELETE /admin/users/:id). The admin must give a reason
 * and type DELETE exactly — the server re-checks `confirm`, so this is not
 * the only guard, but it is the one that stops a mis-click.
 */
export function DeleteAccountDialog({
  userId,
  userName,
  open,
  onOpenChange,
  onDone,
}: DeleteAccountDialogProps) {
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const queryClient = useQueryClient();

  function reset() {
    setReason("");
    setConfirmText("");
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  const mutation = useMutation({
    mutationFn: () =>
      api.delete(`/admin/users/${userId}`, {
        reason: reason.trim(),
        confirm: CONFIRM_WORD,
      }),
    onSuccess: () => {
      toast.success("Account permanently deleted");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      handleOpenChange(false);
      onDone?.();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Delete failed");
    },
  });

  const confirmed = confirmText.trim() === CONFIRM_WORD;
  const canSubmit = confirmed && reason.trim().length >= 3 && !mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permanently delete {userName ?? "this user"}</DialogTitle>
          <DialogDescription>
            This erases the account right now. There is no grace period and no
            restore.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <p className="mb-2 flex items-center gap-2 font-medium text-destructive">
              <AlertTriangle className="size-4" />
              This cannot be undone
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>All photos and the profile picture (database and storage)</li>
              <li>Profile details, interests, location and answers</li>
              <li>Connections, requests, favorites, hides and notifications</li>
              <li>Every login session (they are signed out immediately)</li>
              <li>Name, email and phone number</li>
            </ul>
            <p className="mt-2 text-muted-foreground">
              Payments, blocks and reports are kept without personal details.
              The phone number becomes free to sign up again. To keep someone
              out, use Ban instead.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="delete-reason">
              Reason (required, shown in the audit log)
            </Label>
            <Textarea
              id="delete-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={3}
              maxLength={200}
              rows={3}
              autoFocus
              placeholder="User requested account deletion by email"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="delete-confirm">
              Type <span className="font-mono font-semibold">{CONFIRM_WORD}</span> to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={CONFIRM_WORD}
              aria-invalid={confirmText.length > 0 && !confirmed}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!canSubmit}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
            Delete permanently
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
