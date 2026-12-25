import type { MissionSubmissionRow } from "@hype/contracts/mission-submissions";
import Link from "next/link";

import { CASE_LINK } from "@/components/admin/kit/case-card";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { REVIEW_STATUS } from "@/components/mvm/mission-review-text";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { submissionHref } from "./submission-text";

interface RowProps {
	row: MissionSubmissionRow;
}

/** What it is, where it stands and how long it waits; the title opens it. */
export function MissionHead({ row }: RowProps) {
	const { label, tone } = REVIEW_STATUS[row.result];
	return (
		<div className="grid min-w-0 gap-1.5">
			<div className="flex flex-wrap items-center gap-2">
				<StatusPill tone={tone}>{label}</StatusPill>
				{row.needsRafmod ? (
					<StatusPill tone="accent">Needs rafmod</StatusPill>
				) : null}
				{row.version > 1 ? (
					<StatusPill>Version {row.version}</StatusPill>
				) : null}
				{row.tests.length > 0 ? <StatusPill>Tested</StatusPill> : null}
			</div>
			<h2 className="wrap-anywhere font-semibold text-lg leading-tight">
				<Link className={CASE_LINK} href={submissionHref(row.id)}>
					{row.title}
				</Link>
			</h2>
			<p className="wrap-anywhere text-muted-foreground text-sm">
				{row.map} · {countLabel(row.waves, "wave")} ·{" "}
				<RelativeTime
					date={row.decidedAt ?? row.submittedAt}
					prefix={row.decidedAt ? "Decided" : "Sent"}
					withTitle
				/>
			</p>
		</div>
	);
}

export function MissionMaker({ row: { maker } }: RowProps) {
	return (
		<Person
			avatar={maker.avatar}
			id={maker.id}
			name={maker.name}
			size="sm"
			steamId={maker.steamId}
		/>
	);
}
