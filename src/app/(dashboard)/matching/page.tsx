"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import type {
  AdminAgeGroup,
  AgeGroupInput,
  DiscoverySettings,
  RankingSettings,
  RankingWeights,
} from "@/lib/types";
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

const AGE_GROUPS_KEY = ["age-groups"];
const DISCOVERY_KEY = ["settings", "discovery"];
const RANKING_KEY = ["settings", "ranking"];

/** One editable row. Ages are strings while typing; blank max = "and over". */
interface Row {
  rowId: string;
  id?: string;
  key: string;
  labelMz: string;
  minAge: string;
  maxAge: string;
  userCount: number;
  originalKey?: string;
}

const toRows = (groups: AdminAgeGroup[]): Row[] =>
  groups.map((g) => ({
    rowId: g.id,
    id: g.id,
    key: g.key,
    labelMz: g.labelMz ?? "",
    minAge: String(g.minAge),
    maxAge: g.maxAge === null ? "" : String(g.maxAge),
    userCount: g.userCount,
    originalKey: g.key,
  }));

export default function MatchingPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Matching</h1>
        <p className="text-sm text-muted-foreground">
          The age groups people pick from, how far away people can be to show up in
          the feeds, and what the feeds rank by. Changes reach the apps within about
          a minute.
        </p>
      </div>
      <AgeGroupsPanel />
      <DistancePanel />
      <RankingPanel />
    </div>
  );
}

function AgeGroupsPanel() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: AGE_GROUPS_KEY,
    queryFn: () => api.get<AdminAgeGroup[]>("/admin/age-groups"),
  });

  const [rows, setRows] = useState<Row[]>([]);
  // Reset the editor whenever fresh data arrives (load, or after a save) —
  // adjusted during render, React's recommended alternative to an effect.
  const [syncedFrom, setSyncedFrom] = useState<AdminAgeGroup[] | undefined>();
  if (data && data !== syncedFrom) {
    setSyncedFrom(data);
    setRows(toRows(data));
  }

  const dirty = data ? JSON.stringify(toRows(data)) !== JSON.stringify(rows) : false;
  const renamed = rows.filter((r) => r.originalKey && r.originalKey !== r.key.trim());
  const removed = (data ?? []).filter((g) => !rows.some((r) => r.id === g.id));

  const update = (rowId: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));

  const addRow = () =>
    setRows((rs) => [
      ...rs,
      {
        rowId: `new-${Date.now()}`,
        key: "",
        labelMz: "",
        minAge: "",
        maxAge: "",
        userCount: 0,
      },
    ]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const groups: AgeGroupInput[] = rows.map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        key: r.key.trim(),
        labelMz: r.labelMz.trim() || null,
        minAge: Number(r.minAge),
        maxAge: r.maxAge.trim() === "" ? null : Number(r.maxAge),
      }));
      return api.put<AdminAgeGroup[]>("/admin/age-groups", { groups });
    },
    onSuccess: (saved) => {
      toast.success("Age groups saved");
      queryClient.setQueryData(AGE_GROUPS_KEY, saved);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Save failed", {
        duration: 10_000,
      });
    },
  });

  function save() {
    const warnings: string[] = [];
    if (renamed.length > 0) {
      warnings.push(
        `Renaming ${renamed.map((r) => `"${r.originalKey}" → "${r.key.trim()}"`).join(", ")} also updates every user who picked it.`,
      );
    }
    if (removed.length > 0) {
      warnings.push(
        `Deleting ${removed.map((g) => `"${g.key}"`).join(", ")} removes it from every user's choices.`,
      );
    }
    if (warnings.length > 0 && !window.confirm(`${warnings.join("\n\n")}\n\nSave?`)) {
      return;
    }
    saveMutation.mutate();
  }

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Age groups</h2>
          <p className="text-sm text-muted-foreground">
            Together the groups must cover every age from 18 up, with no gaps or
            overlaps. Leave the oldest group&apos;s max age blank for &ldquo;and
            over&rdquo;. Everyone is re-sorted into the new ranges when you save, and
            again every night as people get older.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={addRow}>
            <Plus className="size-3.5" /> Add group
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!dirty || saveMutation.isPending}
            onClick={() => data && setRows(toRows(data))}
          >
            Undo changes
          </Button>
          <Button size="sm" disabled={!dirty || saveMutation.isPending} onClick={save}>
            {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Label (English)</TableHead>
              <TableHead>Mizo</TableHead>
              <TableHead className="w-28">Min age</TableHead>
              <TableHead className="w-28">Max age</TableHead>
              <TableHead className="w-20">Users</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <TableRow key={row.rowId}>
                <TableCell>
                  <Input
                    value={row.key}
                    onChange={(e) => update(row.rowId, { key: e.target.value })}
                    placeholder="18-25"
                    maxLength={20}
                    aria-label="Label (English)"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={row.labelMz}
                    onChange={(e) => update(row.rowId, { labelMz: e.target.value })}
                    maxLength={50}
                    aria-label="Label (Mizo)"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={18}
                    max={120}
                    value={row.minAge}
                    onChange={(e) => update(row.rowId, { minAge: e.target.value })}
                    aria-label="Minimum age"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={18}
                    max={120}
                    value={row.maxAge}
                    onChange={(e) => update(row.rowId, { maxAge: e.target.value })}
                    placeholder="and over"
                    aria-label="Maximum age"
                  />
                </TableCell>
                <TableCell className="font-mono tabular-nums">{row.userCount}</TableCell>
                <TableCell>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    disabled={rows.length <= 1}
                    onClick={() => setRows((rs) => rs.filter((r) => r.rowId !== row.rowId))}
                    title="Delete"
                    aria-label={`Delete ${row.key || "group"}`}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        The English label is what the apps show and send, so renaming a group
        updates the users who picked it. Users counts who is in each group by their
        own age.
      </p>
    </section>
  );
}

function DistancePanel() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: DISCOVERY_KEY,
    queryFn: () => api.get<DiscoverySettings>("/admin/settings/discovery"),
  });
  const [radius, setRadius] = useState("");
  const [syncedFrom, setSyncedFrom] = useState<DiscoverySettings | undefined>();
  if (data && data !== syncedFrom) {
    setSyncedFrom(data);
    setRadius(String(data.radiusKm));
  }

  const value = Number(radius);
  const valid = Number.isInteger(value) && value >= 1 && value <= 1000;

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch<DiscoverySettings>("/admin/settings/discovery", { radiusKm: value }),
    onSuccess: (saved) => {
      toast.success("Distance saved");
      queryClient.setQueryData(DISCOVERY_KEY, saved);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Save failed");
    },
  });

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">Distance</h2>
        <p className="text-sm text-muted-foreground">
          How far away people can be to appear in Match and Discover. Anyone further
          is never shown. Within the distance, closer people still rank higher.
        </p>
      </div>
      <form
        className="flex items-end gap-3 rounded-lg border border-border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) saveMutation.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="radius-km">Maximum distance (km)</Label>
          <Input
            id="radius-km"
            type="number"
            min={1}
            max={1000}
            className="w-40"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          disabled={!valid || !data || value === data.radiusKm || saveMutation.isPending}
        >
          {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
          Save
        </Button>
        {data?.source === "env" && (
          <p className="pb-2 text-xs text-muted-foreground">
            Using the server default. Saving here overrides it.
          </p>
        )}
        {!valid && radius !== "" && (
          <p className="pb-2 text-xs text-destructive">Enter a whole number from 1 to 1000.</p>
        )}
      </form>
    </section>
  );
}

type Feed = "match" | "explore";
type WeightForm = Record<keyof RankingWeights, string>;

const DEFAULT_WEIGHTS: Record<Feed, RankingWeights> = {
  match: { bracket: 0.4, distance: 0.4, interest: 0.2 },
  explore: { bracket: 0, distance: 1, interest: 0 },
};

const FACTORS: { key: keyof RankingWeights; label: string; hint: string }[] = [
  { key: "bracket", label: "Age preference", hint: "In the age groups they picked" },
  { key: "distance", label: "Distance", hint: "Closer first" },
  { key: "interest", label: "Shared interests", hint: "More in common first" },
];

const FEEDS: { feed: Feed; title: string; help: string }[] = [
  {
    feed: "match",
    title: "Match",
    help: "The ranked Match feed.",
  },
  {
    feed: "explore",
    title: "Discover",
    help: "Distance only by default: “who’s nearby”.",
  },
];

const toForm = (w: RankingWeights): WeightForm => ({
  bracket: String(w.bracket),
  distance: String(w.distance),
  interest: String(w.interest),
});

const parse = (f: WeightForm): RankingWeights | null => {
  const w = {
    bracket: Number(f.bracket),
    distance: Number(f.distance),
    interest: Number(f.interest),
  };
  const ok = Object.values(w).every(
    // At most 2 decimals — compared with a tolerance, since 0.29 * 100 is
    // 28.999999999999996 in floating point.
    (n) =>
      Number.isFinite(n) &&
      n >= 0 &&
      n <= 10 &&
      Math.abs(Math.round(n * 100) - n * 100) < 1e-9,
  );
  if (!ok || w.bracket + w.distance + w.interest <= 0) return null;
  return w;
};

const same = (a: RankingWeights, b: RankingWeights) =>
  a.bracket === b.bracket && a.distance === b.distance && a.interest === b.interest;

function RankingPanel() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: RANKING_KEY,
    queryFn: () => api.get<RankingSettings>("/admin/settings/ranking"),
  });

  const [forms, setForms] = useState<Record<Feed, WeightForm> | null>(null);
  const [syncedFrom, setSyncedFrom] = useState<RankingSettings | undefined>();
  if (data && data !== syncedFrom) {
    setSyncedFrom(data);
    setForms({ match: toForm(data.match.weights), explore: toForm(data.explore.weights) });
  }

  const parsed = forms
    ? { match: parse(forms.match), explore: parse(forms.explore) }
    : null;
  const changed = (feed: Feed) =>
    !!data && !!parsed?.[feed] && !same(parsed[feed], data[feed].weights);
  const valid = !!parsed?.match && !!parsed?.explore;
  const dirty = changed("match") || changed("explore");

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch<RankingSettings>("/admin/settings/ranking", {
        ...(changed("match") ? { match: parsed!.match } : {}),
        ...(changed("explore") ? { explore: parsed!.explore } : {}),
      }),
    onSuccess: (saved) => {
      toast.success("Ranking saved");
      queryClient.setQueryData(RANKING_KEY, saved);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Save failed");
    },
  });

  const setField = (feed: Feed, key: keyof RankingWeights, value: string) =>
    setForms((f) => (f ? { ...f, [feed]: { ...f[feed], [key]: value } } : f));

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Ranking</h2>
          <p className="text-sm text-muted-foreground">
            How much each factor counts when ordering a feed. Higher means it matters
            more; only the relative sizes matter, shown as a share. Distance falls off
            steeply, so above about a 50% share Match sorts almost purely by distance.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!forms}
            onClick={() =>
              setForms({
                match: toForm(DEFAULT_WEIGHTS.match),
                explore: toForm(DEFAULT_WEIGHTS.explore),
              })
            }
          >
            Reset to defaults
          </Button>
          <Button
            size="sm"
            disabled={!valid || !dirty || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {FEEDS.map(({ feed, title, help }) => {
          const form = forms?.[feed];
          const w = parsed?.[feed];
          const total = w ? w.bracket + w.distance + w.interest : 0;
          return (
            <div key={feed} className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div>
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="text-xs text-muted-foreground">
                  {help}
                  {data?.[feed].source === "env" && " Using the server default."}
                </p>
              </div>
              {FACTORS.map(({ key, label, hint }) => (
                <div key={key} className="flex items-center gap-3">
                  <div className="flex-1">
                    <Label htmlFor={`${feed}-${key}`}>{label}</Label>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                  </div>
                  <Input
                    id={`${feed}-${key}`}
                    type="number"
                    min={0}
                    max={10}
                    step={0.05}
                    className="w-24"
                    value={form?.[key] ?? ""}
                    disabled={!form}
                    onChange={(e) => setField(feed, key, e.target.value)}
                  />
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {w && total > 0 ? `${Math.round((w[key] / total) * 100)}%` : "—"}
                  </span>
                </div>
              ))}
              {form && !w && (
                <p className="text-xs text-destructive">
                  Use numbers from 0 to 10 (up to 2 decimals), with at least one above 0.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
