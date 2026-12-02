import { Badge } from "@/components/ui/badge";
import { Bot, UserCheck, CheckCircle2 } from "lucide-react";
import type { ConversationStatus, SenderType, DeliveryStatus } from "@/lib/whatsapp/types";

export function StatusBadge({ status }: { status: ConversationStatus }) {
  switch (status) {
    case "HUMAN_HANDOFF":
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-md border-amber-300/70 bg-amber-50 font-medium text-amber-700"
        >
          <UserCheck className="h-3 w-3" /> Needs Human
        </Badge>
      );
    case "RESOLVED":
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-md border-brand/30 bg-brand-soft font-medium text-brand"
        >
          <CheckCircle2 className="h-3 w-3" /> Resolved
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="gap-1.5 rounded-md border-ink/15 bg-cream font-medium text-ink-soft"
        >
          <Bot className="h-3 w-3" /> AI Active
        </Badge>
      );
  }
}

export function SenderTag({ sender }: { sender: SenderType }) {
  const map: Record<SenderType, { label: string; className: string }> = {
    CUSTOMER: { label: "Customer", className: "bg-cream text-ink-soft" },
    AI: { label: "AI Bot", className: "bg-lime text-ink" },
    AGENT: { label: "Human Agent", className: "bg-orange-100 text-orange-800" },
    SYSTEM: { label: "System", className: "bg-cream text-ink-muted" },
  };
  const item = map[sender];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium ${item.className}`}
    >
      {item.label}
    </span>
  );
}

export function DeliveryTag({ status }: { status: DeliveryStatus }) {
  if (status === "SENT") return <span className="text-[10px] font-semibold text-brand">sent</span>;
  if (status === "FAILED") return <span className="text-[10px] font-semibold text-red-600">delivery failed</span>;
  if (status === "NOT_CONFIGURED") return <span className="text-[10px] font-semibold text-amber-600">WhatsApp not connected</span>;
  if (status === "SANDBOX") return <span className="text-[10px] font-semibold text-ink-muted">sandbox</span>;
  return null;
}
