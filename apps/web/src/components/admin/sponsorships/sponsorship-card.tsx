"use client";

// A creator video that waits, ready to watch and answer in the list (#2002).
// The video and the rest load when the card comes on screen.
import {
	SPONSORSHIP_STATUS_TEXT,
	type SponsorshipRow,
} from "@hype/contracts/admin-sponsorships";
import { Skeleton } from "@hype/ui/components/skeleton";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";

import { CASE_LINK } from "@/components/admin/kit/case-card";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel } from "@/components/admin/kit/surface";
import { useSeen } from "@/components/admin/kit/use-seen";
import { RelativeTime } from "@/components/site/relative-time";

import { STATUS_TONE } from "./sponsorship-text";

const loading = () => <Skeleton className="h-80 rounded-xl" />;

/* The player, the editor and the conversation: not in the list's code. */
const SponsorshipBody = dynamic(
	() => import("./sponsorship-body").then((m) => m.SponsorshipBody),
	{ loading }
);

export function SponsorshipCard({ row }: { row: SponsorshipRow }) {
	const { ref, seen } = useSeen<HTMLDivElement>();
	const { sponsor } = row;
	return (
		<div ref={ref}>
			<Panel className="grid gap-5">
				<div className="grid min-w-0 gap-3">
					<StatusPill tone={STATUS_TONE[row.status]}>
						{SPONSORSHIP_STATUS_TEXT[row.status]}
					</StatusPill>
					<h2 className="break-words font-semibold text-lg leading-tight">
						<Link
							className={CASE_LINK}
							href={`/admin/sponsorships/${row.id}` as Route}
						>
							Video of {sponsor.name}
						</Link>
					</h2>
					<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground text-xs">
						<Person
							avatar={sponsor.avatar}
							className="text-foreground text-sm"
							id={sponsor.id}
							name={sponsor.name}
							size="sm"
							steamId={sponsor.steamId}
						/>
						<RelativeTime date={row.createdAt} prefix="Requested" withTitle />
					</div>
				</div>
				{seen ? <SponsorshipBody id={row.id} /> : loading()}
			</Panel>
		</div>
	);
}
