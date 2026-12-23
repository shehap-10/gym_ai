import { Badge, type BadgeTone } from "./Badge";
import { formatMembershipStatus, formatStatusLabel } from "@/lib/format";

const statusConfig: Record<string, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: "Active", tone: "success" },
  UPCOMING: { label: "Upcoming", tone: "info" },
  SUSPENDED: { label: "Suspended", tone: "warning" },
  EXPIRED: { label: "Expired", tone: "warning" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
  CONFIRMED: { label: "Confirmed", tone: "success" },
  ATTENDED: { label: "Attended", tone: "info" },
  SCHEDULED: { label: "Scheduled", tone: "brand" },
  COMPLETED: { label: "Completed", tone: "neutral" },
  FULL: { label: "Full", tone: "danger" },
  AVAILABLE: { label: "Available", tone: "success" },
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const config = statusConfig[status] ?? {
    label: formatStatusLabel(status),
    tone: "neutral" as BadgeTone,
  };
  let displayLabel = label ?? config.label;
  if (!label) {
    if (
      status === "ACTIVE" ||
      status === "UPCOMING" ||
      status === "SUSPENDED" ||
      status === "EXPIRED" ||
      status === "CANCELLED"
    ) {
      displayLabel = formatMembershipStatus(
        status as "ACTIVE" | "UPCOMING" | "SUSPENDED" | "EXPIRED" | "CANCELLED",
      );
    }
  }
  return (
    <Badge tone={config.tone} dot>
      {displayLabel}
    </Badge>
  );
}
