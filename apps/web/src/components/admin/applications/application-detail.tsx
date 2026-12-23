"use client";

// One staff application (/admin/applications/:id, #1363): who applied for
// what, their eligibility as a pass or fail checklist (#500), the answers to
// each question, the public pitch, the card designer accept panel, its
// conversation, edit and delete.
import {
	APPLICATION_STATUS_TEXT,
	type ApplicantEligibility,
	type ApplicationDetail as Detail,
} from "@hype/contracts/admin-applications";
import { CARD_DESIGNER_POSITION } from "@hype/contracts/card-designers";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { CheckCircle2Icon, XCircleIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Person } from "@/components/admin/kit/person";
import { RolePill, StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { RelativeTime } from "@/components/site/relative-time";
import { CardDesignerReviewPanel } from "@/components/support/card-designer-review";
import { toast } from "@/lib/toast";

import { EditApplicationButton } from "./application-editor";
import { checkProgress, positionText, STATUS_TONE } from "./application-text";
import { useApplication, useDeleteApplication } from "./use-applications";

function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="grid gap-0.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

function DeleteButton({ application }: { application: Detail }) {
	const router = useRouter();
	const remove = useDeleteApplication(application.id, () => {
		toast.success("Application deleted. Its ticket is closed.");
		router.replace("/admin/applications");
	});
	return (
		<ReasonDialog
			confirmLabel="Delete application"
			description="The application and its player support go, and its ticket closes; the conversation stays. Logged in the staff log."
			destructive
			onConfirm={(reason) => remove.mutate({ reason })}
			title="Delete this application?"
			trigger={<Button disabled={remove.isPending} variant="destructive" />}
		>
			Delete
		</ReasonDialog>
	);
}

/** Each requirement of the apply form with pass or fail and what was found. */
function Checklist({ eligibility }: { eligibility: ApplicantEligibility }) {
	return (
		<Panel className="grid gap-3">
			<PanelTitle
				hint="The apply form's requirements, against their account as it is now."
				title={
					eligibility.eligible
						? "Eligibility: every check passes"
						: "Eligibility: not eligible"
				}
			/>
			<ul className="grid gap-2 text-sm">
				{eligibility.checks.map((c) => (
					<li className="flex min-w-0 items-start gap-2.5" key={c.key}>
						{c.met ? (
							<CheckCircle2Icon
								aria-label="Pass"
								className="mt-0.5 size-4 shrink-0 text-success"
							/>
						) : (
							<XCircleIcon
								aria-label="Fail"
								className="mt-0.5 size-4 shrink-0 text-destructive"
							/>
						)}
						<span className="min-w-0">
							<span className="block">{c.label}</span>
							<span className="block text-muted-foreground text-xs">
								{checkProgress(c)}
							</span>
						</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}

function Answers({ sections }: { sections: Detail["answers"] }) {
	return (
		<Panel className="grid gap-4">
			<PanelTitle title="Answers" />
			{sections.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					No answers on its ticket.
				</p>
			) : (
				sections.map((section, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: sections are fixed, in the order of the form
					<section className="grid gap-3" key={`${section.title}-${i}`}>
						{section.title ? (
							<h3 className="font-medium text-sm">{section.title}</h3>
						) : null}
						<dl className="grid gap-3 text-sm">
							{section.answers.map((a, j) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: answers are fixed, in the order of the form
								<div className="grid gap-0.5" key={`${a.label}-${j}`}>
									{a.label ? (
										<dt className="text-muted-foreground">{a.label}</dt>
									) : null}
									<dd className="min-w-0 whitespace-pre-wrap break-words">
										{a.value || (
											<span className="text-muted-foreground">No answer</span>
										)}
									</dd>
								</div>
							))}
						</dl>
					</section>
				))
			)}
		</Panel>
	);
}

export function ApplicationDetailView({
	id,
	initial,
	canDelete,
}: {
	id: string;
	initial: Detail;
	/** Admins delete (the API checks the same). */
	canDelete: boolean;
}) {
	const { data: a } = useApplication(id, initial);
	return (
		<div className="grid min-w-0 gap-4">
			<Panel className="grid gap-4">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<Person
						avatar={a.applicant.avatar}
						id={a.applicant.id}
						name={a.applicant.name}
						steamId={a.applicant.steamId}
						sub={a.applicant.steamId}
					/>
					<div className="flex flex-wrap items-center gap-2">
						<StatusPill tone={STATUS_TONE[a.status]}>
							{APPLICATION_STATUS_TEXT[a.status]}
						</StatusPill>
						<EditApplicationButton application={a} key={a.id} />
						{canDelete ? <DeleteButton application={a} /> : null}
					</div>
				</div>
				<dl className="grid gap-3 text-sm">
					<Fact label="Role">{positionText(a.position)}</Fact>
					<Fact label="Sent">
						<RelativeTime date={a.createdAt} withTitle />
						{a.addedBy
							? ` · added by ${a.addedBy.name}`
							: " · by the applicant"}
					</Fact>
					<Fact label="Status">
						{APPLICATION_STATUS_TEXT[a.status]}
						<span className="text-muted-foreground">
							{a.statusSet ? " · set by staff" : " · read from its ticket"}
						</span>
					</Fact>
					<Fact label="Site role now">
						<RolePill role={a.applicant.role} />
					</Fact>
					{a.acceptedAt ? (
						<Fact label="Accepted">
							<RelativeTime date={a.acceptedAt} withTitle />
							{a.acceptedBy ? ` · by ${a.acceptedBy.name}` : null}
						</Fact>
					) : null}
					{a.pitch || a.listed ? (
						<Fact label="Public pitch">
							{a.pitch || <span className="text-muted-foreground">None</span>}
							<span className="block text-muted-foreground text-xs">
								{a.listed
									? `Listed for player support · ${a.supporters} supporters`
									: "Not listed for player support"}
							</span>
						</Fact>
					) : null}
				</dl>
			</Panel>
			<Checklist eligibility={a.eligibility} />
			{a.position === CARD_DESIGNER_POSITION && a.ticketNumber !== null ? (
				<CardDesignerReviewPanel
					number={a.ticketNumber}
					owner={a.applicant.name}
				/>
			) : null}
			<Answers sections={a.answers} />
			<Panel className="flex flex-wrap items-center justify-between gap-3">
				<PanelTitle
					hint={
						a.ticketNumber === null
							? "Its ticket is gone."
							: `Ticket #${a.ticketNumber}${a.ticketStatus === 0 ? ", closed" : ""}. Replies reach the applicant.`
					}
					title="Conversation"
				/>
				{a.ticketNumber === null ? null : (
					<Link
						className={buttonVariants({ variant: "secondary" })}
						href={`/admin/support/tickets/${a.ticketNumber}?thread=1` as Route}
					>
						Open conversation
					</Link>
				)}
			</Panel>
		</div>
	);
}
