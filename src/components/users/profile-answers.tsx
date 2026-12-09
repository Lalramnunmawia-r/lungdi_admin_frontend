"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api-client";
import type { AdminProfileAnswers, ProfileCatalogField } from "@/lib/types";

type Draft = Record<string, { id: string; text: string }[]>;

const SECTION_LABELS: Record<string, string> = {
  appearance: "Appearance",
  looking_for: "Looking for",
  education: "Education",
  lifestyle: "Lifestyle",
  into: "Into",
  social: "Social",
  church: "Church",
  about: "About",
};

function toDraft(data: AdminProfileAnswers): Draft {
  const draft: Draft = {};
  for (const [key, picks] of Object.entries(data.answers)) {
    draft[key] = picks.map((p) => ({ id: p.id, text: p.text ?? "" }));
  }
  return draft;
}

/** Mizo label when there is one, English otherwise — same fallback the app uses. */
function label(en: string, mz: string | null) {
  return mz ? `${en} · ${mz}` : en;
}

export function ProfileAnswers({
  userId,
  data,
}: {
  userId: string;
  data: AdminProfileAnswers;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>({});

  const save = useMutation({
    mutationFn: () => {
      // Only fields whose picks changed — an untouched key stays untouched server-side.
      const profileOptions: Record<string, (string | { optionId: string; text: string })[]> = {};
      for (const section of data.catalog) {
        for (const field of section.fields) {
          const before = (data.answers[field.key] ?? []).map((p) => `${p.id}|${p.text ?? ""}`);
          const now = draft[field.key] ?? [];
          if (before.join(",") === now.map((p) => `${p.id}|${p.text}`).join(",")) continue;
          profileOptions[field.key] = now.map((p) =>
            p.text.trim() ? { optionId: p.id, text: p.text.trim() } : p.id,
          );
        }
      }
      return api.put(`/admin/users/${userId}/profile-options`, { profileOptions });
    },
    onSuccess: () => {
      toast.success("Profile answers updated");
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-fields"] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : "Couldn't save the answers"),
  });

  function startEdit() {
    setDraft(toDraft(data));
    setEditing(true);
  }

  function toggle(field: ProfileCatalogField, optionId: string) {
    setDraft((prev) => {
      const current = prev[field.key] ?? [];
      const has = current.some((p) => p.id === optionId);
      let next;
      if (!field.multiSelect) next = [{ id: optionId, text: "" }];
      else if (has) next = current.filter((p) => p.id !== optionId);
      else next = [...current, { id: optionId, text: "" }];
      return { ...prev, [field.key]: next };
    });
  }

  function setText(fieldKey: string, optionId: string, text: string) {
    setDraft((prev) => ({
      ...prev,
      [fieldKey]: (prev[fieldKey] ?? []).map((p) => (p.id === optionId ? { ...p, text } : p)),
    }));
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Profile answers
        </p>
        {editing ? (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              Save
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={startEdit}>
            <Pencil className="size-4" />
            Edit
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {data.catalog.map((section) => (
          <div key={section.section} className="space-y-3">
            <p className="text-[11px] font-medium text-muted-foreground">
              {SECTION_LABELS[section.section] ?? section.section}
            </p>
            {section.fields.map((field) => {
              const picks = data.answers[field.key] ?? [];
              const tooMany = !field.multiSelect && picks.length > 1;
              return (
                <div key={field.key} className="rounded-md border border-border p-3 text-sm">
                  <p className="font-medium">
                    {label(field.labelEn, field.labelMz)}
                    {field.required && <span className="text-destructive"> *</span>}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {field.multiSelect ? "Multiple choice" : "Single choice"}
                    </span>
                  </p>
                  {!editing ? (
                    picks.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">No answer.</p>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {picks.map((p) => (
                          <span key={p.id} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                            {label(p.labelEn, p.labelMz)}
                            {p.text ? `: ${p.text}` : ""}
                          </span>
                        ))}
                        {tooMany && (
                          <span className="text-xs text-destructive">
                            Several answers on a single-choice question
                          </span>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {field.options.map((option) => {
                        const pick = (draft[field.key] ?? []).find((p) => p.id === option.id);
                        return (
                          <div key={option.id}>
                            <label className="flex cursor-pointer items-center gap-2 text-xs">
                              <input
                                type={field.multiSelect ? "checkbox" : "radio"}
                                name={`${userId}-${field.key}`}
                                checked={!!pick}
                                onChange={() => toggle(field, option.id)}
                              />
                              {label(option.labelEn, option.labelMz)}
                            </label>
                            {pick && option.allowsText && (
                              <Input
                                className="mt-1 h-7 text-xs"
                                placeholder={option.textLabelEn ?? "Details (optional)"}
                                maxLength={100}
                                value={pick.text}
                                onChange={(e) => setText(field.key, option.id, e.target.value)}
                              />
                            )}
                          </div>
                        );
                      })}
                      {!field.required && (draft[field.key] ?? []).length > 0 && (
                        <button
                          type="button"
                          className="text-xs text-muted-foreground underline"
                          onClick={() => setDraft((prev) => ({ ...prev, [field.key]: [] }))}
                        >
                          Clear answer
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
