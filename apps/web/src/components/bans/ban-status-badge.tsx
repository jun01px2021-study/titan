import type { PublicBanStatus } from "@hype/contracts/public-bans";
import { Badge } from "@hype/ui/components/badge";

const STATUS: Record<
	PublicBanStatus,
	{
		className?: string;
		label: string;
		variant: "destructive" | "outline" | "secondary";
	}
> = {
	active: { label: "Active", variant: "destructive" },
	expired: {
		className: "text-muted-foreground",
		label: "Expired",
		variant: "secondary",
	},
	lifted: { className: "text-success", label: "Lifted", variant: "outline" },
};

/** Where a ban stands: Active (red), Expired (muted) or Lifted (green). */
export function BanStatusBadge({ status }: { status: PublicBanStatus }) {
	const { className, label, variant } = STATUS[status];
	return (
		<Badge className={className} variant={variant}>
			{label}
		</Badge>
	);
}
