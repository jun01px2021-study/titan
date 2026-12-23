"use client";

// One creator sponsorship (/admin/sponsorships/:id, #1363): its facts, the
// approve panel (it gives the YouTuber tag), its conversation, the sponsor's
// sponsored servers (owner only, their own pages), edit and delete.
import {
	type SponsorshipDetail as Detail,
	SPONSORSHIP_STATUS_TEXT,
} from "@hype/contracts/admin-sponsorships";
import { Button, buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { RelativeTime } from "@/components/site/relative-time";
import { SponsorshipReviewPanel } from "@/components/support/sponsorship-review";
import { toast } from "@/lib/toast";

import { EditSponsorshipButton } from "./sponsorship-editor";
import { periodText, STATUS_TONE } from "./sponsorship-text";
import {
	useDeleteSponsorship,
	useRefreshSponsorships,
	useSponsorship,
} from "./use-sponsorships";

function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="grid gap-0.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

function DeleteButton({ sponsorship }: { sponsorship: Detail }) {
	const router = useRouter();
	const remove = useDeleteSponsorship(sponsorship.id, () => {
		toast.success("Sponsorship deleted. Its ticket is closed.");
		router.replace("/admin/sponsorships");
	});
	return (
		<ReasonDialog
			confirmLabel="Delete sponsorship"
			description="The sponsorship goes and its ticket closes; the conversation stays. A YouTuber tag it gave stays too (change it on the player's page). Logged in the staff log."
			destructive
			onConfirm={(reason) => remove.mutate({ reason })}
			title="Delete this sponsorship?"
			trigger={<Button disabled={remove.isPending} variant="destructive" />}
		>
			Delete
		</ReasonDialog>
	);
}

/** The sponsor's sponsored server orders; their pages are the owner's. */
function SponsoredServers({
	servers,
}: {
	servers: Detail["sponsoredServers"];
}) {
	if (servers.length === 0) {
		return <span className="text-muted-foreground">None</span>;
	}
	return (
		<ul className="grid gap-1">
			{servers.map((s) => (
				<li key={s.number}>
					<Link
						className="text-primary underline-offset-4 hover:underline"
						href={`/admin/support/servers/${s.number}` as Route}
					>
						#{s.number} {s.label}
					</Link>{" "}
					<span className="text-muted-foreground">({s.status})</span>
				</li>
			))}
		</ul>
	);
}

export function SponsorshipDetailView({
	id,
	initial,
	canDelete,
	isOwner,
}: {
	id: string;
	initial: Detail;
	/** Admins delete (the API checks the same). */
	canDelete: boolean;
	/** Only the owner opens sponsored server orders. */
	isOwner: boolean;
}) {
	const { data: s } = useSponsorship(id, initial);
	const refresh = useRefreshSponsorships();
	return (
		<div className="grid gap-4">
			<Panel className="grid gap-4">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<Person
						avatar={s.sponsor.avatar}
						id={s.sponsor.id}
						name={s.sponsor.name}
						steamId={s.sponsor.steamId}
						sub={s.sponsor.steamId}
					/>
					<div className="flex flex-wrap items-center gap-2">
						<StatusPill tone={STATUS_TONE[s.status]}>
							{SPONSORSHIP_STATUS_TEXT[s.status]}
						</StatusPill>
						<EditSponsorshipButton key={s.id} sponsorship={s} />
						{canDelete ? <DeleteButton sponsorship={s} /> : null}
					</div>
				</div>
				<dl className="grid gap-3 text-sm">
					<Fact label="Server">
						{s.server || <span className="text-muted-foreground">Not set</span>}
					</Fact>
					<Fact label="Amount">
						{s.rewardGems === null ? (
							"Not paid"
						) : (
							<CurrencyAmount amount={s.rewardGems} currency="gems" />
						)}
					</Fact>
					<Fact label="Period">{periodText(s.period)}</Fact>
					<Fact label="Video">
						<a
							className="text-primary underline-offset-4 hover:underline"
							href={s.link}
							rel="noopener noreferrer"
							target="_blank"
						>
							{s.link}
						</a>
					</Fact>
					<Fact label="YouTube channel">
						{s.youtubeHandle ? `@${s.youtubeHandle}` : "Not given"}
					</Fact>
					<Fact label="Description">
						{s.description || (
							<span className="text-muted-foreground">None</span>
						)}
					</Fact>
					<Fact label="Requested">
						<RelativeTime date={s.createdAt} withTitle />
						{s.addedBy ? ` · added by ${s.addedBy.name}` : " · by the sponsor"}
					</Fact>
					{isOwner ? (
						<Fact label="Sponsored servers">
							<SponsoredServers servers={s.sponsoredServers} />
						</Fact>
					) : null}
				</dl>
			</Panel>
			{s.ticketNumber === null ? null : (
				<SponsorshipReviewPanel
					number={s.ticketNumber}
					onApproved={refresh}
					owner={s.sponsor.name}
				/>
			)}
			<Panel className="flex flex-wrap items-center justify-between gap-3">
				<PanelTitle
					hint={
						s.ticketNumber === null
							? "Its ticket is gone."
							: `Ticket #${s.ticketNumber}${s.ticketStatus === 0 ? ", closed" : ""}. Replies reach the sponsor.`
					}
					title="Conversation"
				/>
				{s.ticketNumber === null ? null : (
					<Link
						className={buttonVariants({ variant: "secondary" })}
						href={`/admin/support/tickets/${s.ticketNumber}?thread=1` as Route}
					>
						Open conversation
					</Link>
				)}
			</Panel>
		</div>
	);
}
