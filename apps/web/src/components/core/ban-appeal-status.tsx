import {
	BAN_APPEAL_STATUS_TEXT,
	type BanAppealState,
	type BanAppealStatus,
} from "@hype/contracts/ban-appeal";
import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps } from "react";
import { StatusBadge } from "@/components/support/status-badge";
import { ViewerDate } from "./viewer-date";

const TONES: Record<
	BanAppealState,
	ComponentProps<typeof StatusBadge>["tone"]
> = {
	accepted: "positive",
	denied: "negative",
	new: "info",
	reviewing: "warning",
	shortened: "positive",
};

/** Where a ban appeal stands (#1629). */
export function BanAppealStatusBadge({ status }: { status: BanAppealState }) {
	return (
		<StatusBadge label={BAN_APPEAL_STATUS_TEXT[status]} tone={TONES[status]} />
	);
}

/** One of the player's own appeals on the ban page; `token` stays in the link. */
export const banAppealHref = (number: number, token?: string): Route =>
	`/banned/${number}${
		token ? `?ban=${encodeURIComponent(token)}` : ""
	}` as Route;

/** The player's other appeals, newest first. */
export function OtherBanAppeals({
	appeals,
	token,
}: {
	appeals: BanAppealStatus[];
	token?: string;
}) {
	if (appeals.length === 0) {
		return null;
	}
	return (
		<section aria-labelledby="other-appeals-title" className="space-y-3">
			<h2 className="font-semibold text-lg" id="other-appeals-title">
				Your other appeals
			</h2>
			<ul className="divide-y overflow-hidden rounded-xl bg-tint">
				{appeals.map((appeal) => (
					<li key={appeal.number}>
						<Link
							className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 text-sm hover:bg-muted/50"
							href={banAppealHref(appeal.number, token)}
						>
							<span className="font-medium">Appeal #{appeal.number}</span>
							<span className="flex items-center gap-3">
								<ViewerDate
									at={appeal.createdAt}
									className="text-muted-foreground text-xs"
								/>
								<BanAppealStatusBadge status={appeal.status} />
							</span>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}
