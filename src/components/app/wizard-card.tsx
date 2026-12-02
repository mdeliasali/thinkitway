"use client";

import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import type { HealthDTO } from "@/lib/whatsapp/types";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DUR, EASE_OUT, ROW_STAGGER, SignatureButton } from "./design-system";

type WizardTarget = "inbox" | "faqs" | "hours" | "settings" | "sandbox";

interface WizardCardProps {
  health: HealthDTO | null;
  onGo: (view: WizardTarget) => void;
}

interface WizardStep {
  label: string;
  hint: string;
  done: boolean;
  target: WizardTarget;
}

function buildSteps(health: HealthDTO): WizardStep[] {
  return [
    {
      label: "Connect your WhatsApp number",
      hint:
        health.waConnected && health.waDisplayPhone
          ? `Connected as ${health.waDisplayPhone}`
          : "Link your business number",
      done: health.setupSteps.connectWhatsapp,
      target: "settings",
    },
    {
      label: "Check AI replies & working hours",
      hint:
        health.setupSteps.aiKey && health.setupSteps.workingHours
          ? "AI and hours are set"
          : "Add your AI key and set open hours",
      done: health.setupSteps.aiKey && health.setupSteps.workingHours,
      target: "hours",
    },
    {
      label: "Add your first 5 FAQs",
      hint: `${Math.min(health.activeFaqs, 5)}/5 active FAQs`,
      done: health.setupSteps.firstFaqs,
      target: "faqs",
    },
    {
      label: "Test the bot in the Sandbox",
      hint: "Try it before going live",
      done: health.setupSteps.sandboxTested,
      target: "sandbox",
    },
  ];
}

/** Setup checklist that hides itself once every step is complete. */
export function WizardCard({ health, onGo }: WizardCardProps) {
  if (!health) return null;

  const steps = buildSteps(health);
  const completed = steps.filter((s) => s.done).length;

  // Fully set up: the checklist disappears.
  if (completed === steps.length) return null;

  const percent = Math.round((completed / steps.length) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.cardIn, delay: 0.12, ease: EASE_OUT }}
    >
      <Card className="py-5">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-5">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold text-ink">Setup</CardTitle>
            <CardDescription className="text-sm text-ink-muted">
              {completed} of {steps.length} done
            </CardDescription>
          </div>
          <span className="font-mono text-sm font-medium tabular-nums text-ink-soft">
            {percent}%
          </span>
        </CardHeader>
        <CardContent className="space-y-4 px-5">
          <Progress
            value={percent}
            aria-label={`Setup progress ${percent} percent`}
            className="h-1.5"
          />

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {steps.map((step, i) => (
              <motion.div
                key={step.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DUR.uiIn, delay: 0.16 + i * ROW_STAGGER, ease: EASE_OUT }}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors duration-150",
                  step.done
                    ? "border-brand/20 bg-brand-soft/50"
                    : "border-ink/10 bg-white hover:border-brand/30 hover:shadow-[var(--shadow-soft)]"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-6 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-semibold",
                      step.done
                        ? "border-brand/30 bg-brand-soft text-olive-deep"
                        : "border-ink/15 bg-cream text-ink-muted"
                    )}
                    aria-hidden="true"
                  >
                    {step.done ? <Check className="h-3.5 w-3.5" /> : String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "truncate text-sm font-medium",
                        step.done ? "text-ink-muted line-through" : "text-ink"
                      )}
                    >
                      {step.label}
                    </p>
                    <p className="truncate text-xs text-ink-muted">{step.hint}</p>
                  </div>
                </div>
                {!step.done && (
                  <SignatureButton
                    variant="ghost"
                    className="shrink-0"
                    onClick={() => onGo(step.target)}
                    icon={<ArrowRight className="h-4 w-4" />}
                    ariaLabel={`Set up: ${step.label}`}
                  >
                    Set up
                  </SignatureButton>
                )}
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
