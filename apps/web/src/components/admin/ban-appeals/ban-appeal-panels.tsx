"use client";

// What staff check before they decide a ban appeal (/admin/ban-appeals/:number,
// #1629): the ban, the player's other bans and appeals, reports against them
// and the staff vote.
import type {
	AdminBanAppealDetail,
	AppealBan,
	BanAppealVote,
} from "@hype/contracts/admin-ban-appeals";
import { BAN_APPEAL_STATUS_TEXT } from "@hype/contracts/ban-appeal";
import { buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ViewerDate } from "@/components/core/viewer-date";

import { STATUS_TONE } from "./ban-appeal-text";

const LINK =
	"rounded-md font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export function Fact({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="grid gap-0.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

function BanEnds({ ban }: { ban: AppealBan }) {
	if (ban.revokedAt) {
		return (
			<>
				Lifted <ViewerDate at={ban.revokedAt} format="time" />
			</>
		);
	}
	return ban.expiresAt ? (
		<ViewerDate at={ban.expiresAt} format="time" />
	) : (
		"Never"
	);
}

/** The ban the appeal is about, and the one that holds now if it changed. */
export function BanPanel({ appeal }: { appeal: AdminBanAppealDetail }) {
	const { currentBan } = appeal;
	const ban = appeal.ban ?? currentBan;
	if (!ban) {
		return (
			<Panel>
				<PanelTitle
					hint="The player is not banned, and the ban was not recorded with the appeal."
					title="Ban"
				/>
			</Panel>
		);
	}
	const changed =
		currentBan !== null &&
		(currentBan.id !== ban.id || currentBan.expiresAt !== ban.expiresAt);
	return (
		<Panel className="grid gap-4">
			<PanelTitle
				actions={
					<StatusPill tone={currentBan ? "bad" : "good"}>
						{currentBan ? "Banned now" : "Not banned now"}
					</StatusPill>
				}
				title="Ban"
			/>
			<dl className="grid gap-3 text-sm">
				<Fact label="Reason">{ban.reason || "No reason given"}</Fact>
				<Fact label="Length">{ban.length}</Fact>
				<Fact label="Banned by">{ban.bannedBy?.name ?? "The site"}</Fact>
				{ban.issuedAt ? (
					<Fact label="Given">
						<ViewerDate at={ban.issuedAt} format="time" />
					</Fact>
				) : null}
				<Fact label="Ends">
					<BanEnds ban={ban} />
				</Fact>
				<Fact label="Where">{ban.scope}</Fact>
				{changed && currentBan ? (
					<Fact label="Ban now">
						{currentBan.reason || "No reason given"} · {currentBan.length} ·
						ends: <BanEnds ban={currentBan} />
					</Fact>
				) : null}
			</dl>
		</Panel>
	);
}

/** Reports against the player that staff have on record. */
export function EvidencePanel({ appeal }: { appeal: AdminBanAppealDetail }) {
	return (
		<Panel className="grid gap-3">
			<PanelTitle title="Evidence" />
			{appeal.evidence.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					No reports against this player.
				</p>
			) : (
				<ul className="grid gap-3 text-sm">
					{appeal.evidence.map((e) => (
						<li className="min-w-0" key={e.id}>
							<div className="flex flex-wrap items-baseline justify-between gap-x-3">
								<Link className={LINK} href={e.href as Route}>
									{e.title}
								</Link>
								<ViewerDate
									at={e.createdAt}
									className="text-muted-foreground text-xs"
								/>
							</div>
							{e.text ? (
								<p className="line-clamp-4 whitespace-pre-wrap break-words text-muted-foreground">
									{e.text}
								</p>
							) : null}
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}

/** The player's other appeals and every ban they had. */
export function HistoryPanel({ appeal }: { appeal: AdminBanAppealDetail }) {
	return (
		<Panel className="grid gap-4">
			<PanelTitle title="History" />
			<section className="grid gap-2 text-sm">
				<h3 className="font-medium">Other appeals</h3>
				{appeal.earlier.length === 0 ? (
					<p className="text-muted-foreground">None</p>
				) : (
					<ul className="grid gap-2">
						{appeal.earlier.map((a) => (
							<li
								className="flex flex-wrap items-center gap-x-3 gap-y-1"
								key={a.number}
							>
								<Link
									className={LINK}
									href={`/admin/ban-appeals/${a.number}` as Route}
								>
									Appeal #{a.number}
								</Link>
								<StatusPill tone={STATUS_TONE[a.status]}>
									{BAN_APPEAL_STATUS_TEXT[a.status]}
								</StatusPill>
								<ViewerDate
									at={a.createdAt}
									className="text-muted-foreground"
								/>
							</li>
						))}
					</ul>
				)}
			</section>
			<section className="grid gap-2 text-sm">
				<h3 className="font-medium">Bans</h3>
				{appeal.bans.length === 0 ? (
					<p className="text-muted-foreground">None on record</p>
				) : (
					<ul className="grid gap-3">
						{appeal.bans.map((ban, i) => (
							<li className="min-w-0" key={ban.id ?? `old-${i}`}>
								<p className="break-words">{ban.reason || "No reason given"}</p>
								<p className="text-muted-foreground text-xs">
									{ban.length} · by {ban.bannedBy?.name ?? "the site"}
									{ban.issuedAt ? (
										<>
											{" · "}
											<ViewerDate at={ban.issuedAt} />
										</>
									) : null}
									{ban.revokedAt ? (
										<>
											{" · lifted "}
											<ViewerDate at={ban.revokedAt} />
										</>
									) : null}
								</p>
							</li>
						))}
					</ul>
				)}
			</section>
		</Panel>
	);
}

const voteCount = (vote: BanAppealVote) =>
	`${vote.lift} to lift, ${vote.uphold} to keep. ${
		vote.required > 0
			? `${vote.required} on one side decide it.`
			: "Root decides."
	}`;

/** The staff vote on the ban, with a link to vote. */
export function VotePanel({ vote }: { vote: BanAppealVote }) {
	return (
		<Panel className="grid gap-3">
			<PanelTitle
				actions={
					<Link
						className={buttonVariants({
							size: "sm",
							variant: vote.open ? "default" : "secondary",
						})}
						href={`/admin/ban-reviews/${vote.id}` as Route}
					>
						Open vote
					</Link>
				}
				hint={voteCount(vote)}
				title={vote.open ? "Staff vote is running" : "Staff vote ended"}
			/>
			{vote.votes.length > 0 ? (
				<ul className="grid gap-3 text-sm">
					{vote.votes.map((v) => (
						<li className="min-w-0" key={`${v.voter}-${v.createdAt}`}>
							<p className="flex flex-wrap items-center gap-2">
								<span className="font-medium">{v.voter}</span>
								<StatusPill tone={v.choice === "lift" ? "good" : "bad"}>
									{v.choice === "lift" ? "Lift" : "Keep"}
								</StatusPill>
							</p>
							<p className="whitespace-pre-wrap break-words text-muted-foreground">
								{v.reason}
							</p>
						</li>
					))}
				</ul>
			) : null}
		</Panel>
	);
}
