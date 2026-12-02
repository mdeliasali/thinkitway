"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Moon, RefreshCw } from "lucide-react";

import { api, type WorkingHoursResponse } from "@/components/app/api-client";
import { useToast } from "@/hooks/use-toast";
import type { AwayMode, WorkingHourDTO } from "@/lib/whatsapp/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const TIMEZONES = [
  "Asia/Dhaka",
  "Asia/Kolkata",
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
] as const;

const AWAY_OPTIONS: Array<{ value: AwayMode; title: string; desc: string }> = [
  {
    value: "AWAY_WITH_AI",
    title: "Away notice + AI keeps replying",
    desc: "Send the away message first, then the AI still answers common questions.",
  },
  {
    value: "AWAY_ONLY",
    title: "Away notice only",
    desc: "Send only the away message; AI replies pause until back online.",
  },
];

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function HoursView({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [hours, setHours] = useState<WorkingHourDTO[]>([]);
  const [timezone, setTimezone] = useState<string>("UTC");
  const [awayMode, setAwayMode] = useState<AwayMode>("AWAY_WITH_AI");
  const [awayMessage, setAwayMessage] = useState<string>("");

  const [openNow, setOpenNow] = useState<boolean>(false);
  const [todayLabel, setTodayLabel] = useState<string>("");
  const [nextOpenLabel, setNextOpenLabel] = useState<string | null>(null);

  const loadHours = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getWorkingHours();
      applyResponse(res);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load working hours. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  function applyResponse(res: WorkingHoursResponse) {
    setHours([...res.hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek));
    setTimezone(res.timezone);
    setAwayMode((res.awayMode as AwayMode) || "AWAY_WITH_AI");
    setAwayMessage(res.awayMessage);
    setOpenNow(res.openNow);
    setTodayLabel(res.todayLabel);
    setNextOpenLabel(res.nextOpenLabel);
  }

  useEffect(() => {
    queueMicrotask(() => void loadHours());
  }, [loadHours]);

  const timezoneChoices = useMemo(() => {
    if ((TIMEZONES as readonly string[]).includes(timezone)) {
      return [...TIMEZONES];
    }
    return [timezone, ...TIMEZONES];
  }, [timezone]);

  function updateHour(dayOfWeek: number, patch: Partial<WorkingHourDTO>) {
    setHours((prev) =>
      prev.map((h) => (h.dayOfWeek === dayOfWeek ? { ...h, ...patch } : h))
    );
  }

  async function handleSave() {
    if (hours.length === 0) return;
    setSaving(true);
    try {
      const res = await api.saveWorkingHours({
        hours,
        timezone,
        awayMode,
        awayMessage,
      });
      applyResponse(res);
      toast({
        title: "Schedule saved",
        description: "Working hours and away settings are now in effect.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save schedule",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={`hours-skeleton-${i}`} className="h-14 w-full rounded-xl" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-sm font-medium text-ink-soft">{loadError}</p>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 px-4"
            onClick={() => void loadHours()}
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      {/* Status */}
      <div className="flex flex-col gap-3 rounded-lg border border-ink/10 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {openNow ? (
            <Badge
              variant="outline"
              className="gap-1.5 rounded-md border-brand/25 bg-brand-soft px-2.5 py-1 font-medium text-brand"
            >
              <span className="ping h-2 w-2 rounded-full bg-brand" />
              Open now
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1.5 rounded-md border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-700"
            >
              <Moon className="h-3 w-3" />
              Currently outside working hours
            </Badge>
          )}
          {todayLabel && (
            <span className="text-sm text-ink-soft">{todayLabel}</span>
          )}
        </div>
        {nextOpenLabel && (
          <span className="text-sm font-medium text-ink-soft">
            Next open: {nextOpenLabel}
          </span>
        )}
      </div>

      {/* Weekly schedule */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="text-base font-semibold text-ink">
              Weekly schedule
            </CardTitle>
            <CardDescription>
              Turn days on and set open times. Outside these hours the away rules below apply.
              Edits are kept locally until you save.
            </CardDescription>
          </div>
          <div className="w-full max-w-[220px] space-y-2 sm:w-56">
            <Label htmlFor="schedule-timezone" className="text-xs font-medium text-ink-muted">
              Timezone
            </Label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger id="schedule-timezone" className="w-full rounded-lg border-ink/10 bg-white">
                <SelectValue placeholder="Select timezone" />
              </SelectTrigger>
              <SelectContent>
                {timezoneChoices.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {/* Item 5 - enter to submit: Enter in a time field saves the schedule. */}
          <form
            className="stagger space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
          >
          {hours.map((h) => {
            const day = DAY_NAMES[h.dayOfWeek] ?? `Day ${h.dayOfWeek}`;
            const switchId = `day-switch-${h.dayOfWeek}`;
            return (
              <div
                key={h.id}
                className={`flex flex-col gap-3 rounded-lg border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  h.isOpen ? "border-ink/10 bg-white" : "border-ink/10 bg-cream/70"
                }`}
              >
                <div className="flex items-center gap-3 sm:w-56">
                  <Switch
                    id={switchId}
                    checked={h.isOpen}
                    onCheckedChange={(v) => updateHour(h.dayOfWeek, { isOpen: v })}
                    aria-label={`${h.isOpen ? "Close" : "Open"} ${day}`}
                  />
                  <Label
                    htmlFor={switchId}
                    className="cursor-pointer text-sm font-medium leading-none text-ink"
                  >
                    {day}
                  </Label>
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium ${
                      h.isOpen
                        ? "bg-lime-soft text-olive-deep"
                        : "border border-ink/10 bg-cream text-ink-muted"
                    }`}
                  >
                    {h.isOpen ? "Open" : "Closed"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="time"
                    value={h.openTime}
                    disabled={!h.isOpen}
                    onChange={(e) => updateHour(h.dayOfWeek, { openTime: e.target.value })}
                    aria-label={`${day} opening time`}
                    className="w-full rounded-lg border-ink/10 bg-white sm:w-28"
                  />
                  <span className="text-xs font-medium text-ink-muted">to</span>
                  <Input
                    type="time"
                    value={h.closeTime}
                    disabled={!h.isOpen}
                    onChange={(e) => updateHour(h.dayOfWeek, { closeTime: e.target.value })}
                    aria-label={`${day} closing time`}
                    className="w-full rounded-lg border-ink/10 bg-white sm:w-28"
                  />
                </div>
              </div>
            );
          })}
          <div className="flex justify-end pt-1">
            {/* Item 1 - disable on submit for the save round-trip. */}
            <Button
              type="submit"
              disabled={saving}
              className="min-h-11 bg-lime px-5 text-ink ring-1 ring-ink/10 hover:bg-lime-bright"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Schedule
            </Button>
          </div>
          </form>
        </CardContent>
      </Card>

      {/* Away mode + message */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-ink">
            Away mode
          </CardTitle>
          <CardDescription>
            What the bot should do when a message arrives outside working hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Item 5 - enter to submit; the radio cards and away message live
              inside one form so everything saves together. */}
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
          >
          <RadioGroup
            value={awayMode}
            onValueChange={(v) => setAwayMode(v as AwayMode)}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {AWAY_OPTIONS.map((opt) => (
              <Label
                key={opt.value}
                htmlFor={`away-mode-${opt.value}`}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                  awayMode === opt.value
                    ? "border-lime/60 bg-lime-soft/60"
                    : "border-ink/10 bg-white hover:border-lime/50"
                }`}
              >
                <RadioGroupItem id={`away-mode-${opt.value}`} value={opt.value} className="mt-0.5" />
                <span className="space-y-1">
                  <span className="block text-sm font-medium leading-none text-ink">{opt.title}</span>
                  <span className="block text-xs font-normal leading-snug text-ink-soft">
                    {opt.desc}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
          <div className="space-y-2">
            <Label htmlFor="away-message">Away Message</Label>
            <Textarea
              id="away-message"
              rows={3}
              value={awayMessage}
              onChange={(e) => setAwayMessage(e.target.value)}
              placeholder="e.g. We are currently closed. Our team replies during working hours - the assistant can still answer common questions right away."
              className="w-full rounded-lg border-ink/10 bg-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Supports the variables: none - plain text
              </p>
              <p className="text-xs text-ink-muted">
                <span className="font-semibold text-olive">{awayMessage.length}</span> characters
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            {/* Item 1 - disable on submit for the save round-trip. */}
            <Button type="submit" disabled={saving} className="min-h-11 px-5">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Away Settings
            </Button>
          </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
