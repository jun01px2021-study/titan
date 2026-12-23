"use client";

// One ban appeal (/admin/ban-appeals/:number, #1629): who asks, the ban, the
// decision, the conversation, staff notes, evidence and history, with edit,
// reopen and delete.
import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";
import {
	BAN_APPEAL_STATUS_TEXT,
	isOpenBanAppeal,
} from "@hype/contracts/ban-appeal";
import { Button } from "@hype/ui/components/button";
import { useRouter } from "next/navigation";

import { Person } from "@/components/admin/kit/person";
import { RolePill, StatusPill } from "@/components/admin/kit/status-pill";
import { Panel } from "@/components/admin/kit/surface";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { RelativeTime } from "@/components/site/relative-time";
import { toast } from "@/lib/toast";

import { ConversationPanel, NotesPanel } from "./ban-appeal-conversation";
import { DecidePanel } from "./ban-appeal-decide";
import { EditBanAppealButton } from "./ban-appeal-editor";
import {
	BanPanel,
	EvidencePanel,
	Fact,
	HistoryPanel,
	VotePanel,
} from "./ban-appeal-panels";
import { STATUS_TONE } from "./ban-appeal-text";
import {
	useBanAppeal,
	useDeleteBanAppeal,
	useUpdateBanAppeal,
} from "./use-ban-appeals";

function DeleteButton({ appeal }: { appeal: AdminBanAppealDetail }) {
	const router = useRouter();
	const remove = useDeleteBanAppeal(appeal.number, () => {
		toast.success("Appeal deleted.");
		router.replace("/admin/ban-appeals");
	});
	return (
		<ReasonDialog
			confirmLabel="Delete appeal"
			description="The appeal, its conversation and its notes are removed for good. The ban stays as it is. Logged in the staff log."
			destructive
			onConfirm={(reason) => remove.mutate({ reason })}
			title="Delete this appeal?"
			trigger={<Button busy={remove.isPending} variant="destructive" />}
		>
			Delete
		</ReasonDialog>
	);
}

function ReopenButton({ appeal }: { appeal: AdminBanAppealDetail }) {
	const reopen = useUpdateBanAppeal(appeal.number, () =>
		toast.success("Appeal reopened. The ban did not change.")
	);
	return (
		<Button
			busy={reopen.isPending}
			onClick={() => reopen.mutate({ status: "reviewing" })}
			variant="secondary"
		>
			Reopen
		</Button>
	);
}

function SummaryPanel({
	appeal,
	canDelete,
}: {
	appeal: AdminBanAppealDetail;
	canDelete: boolean;
}) {
	const { player } = appeal;
	const open = isOpenBanAppeal(appeal.status);
	return (
		<Panel className="grid gap-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<Person
					avatar={player.avatar}
					id={player.id}
					name={player.name}
					steamId={player.steamId}
					sub={player.steamId}
				/>
				<div className="flex flex-wrap items-center gap-2">
					<StatusPill tone={STATUS_TONE[appeal.status]}>
						{BAN_APPEAL_STATUS_TEXT[appeal.status]}
					</StatusPill>
					{open ? (
						<EditBanAppealButton appeal={appeal} />
					) : (
						<ReopenButton appeal={appeal} />
					)}
					{canDelete ? <DeleteButton appeal={appeal} /> : null}
				</div>
			</div>
			<dl className="grid gap-3 text-sm">
				<Fact label="Sent">
					<RelativeTime date={appeal.createdAt} withTitle />
					{appeal.addedBy
						? ` · added by ${appeal.addedBy.name}`
						: " · by the player"}
				</Fact>
				<Fact label="Site role now">
					<RolePill role={player.role} />
				</Fact>
				{appeal.decidedAt ? (
					<Fact label="Decided">
						<RelativeTime date={appeal.decidedAt} withTitle />
						{appeal.decidedBy ? ` · by ${appeal.decidedBy.name}` : null}
					</Fact>
				) : null}
				{appeal.decisionNote ? (
					<Fact label="Staff reason">
						<span className="whitespace-pre-wrap">{appeal.decisionNote}</span>
					</Fact>
				) : null}
			</dl>
		</Panel>
	);
}

export function BanAppealDetailView({
	initial,
	canDelete,
	root,
}: {
	initial: AdminBanAppealDetail;
	/** Admins delete (the API checks the same). */
	canDelete: boolean;
	/** Root decides over a running staff vote. */
	root: boolean;
}) {
	const { data: appeal } = useBanAppeal(initial);
	return (
		<div className="grid min-w-0 gap-4">
			<SummaryPanel appeal={appeal} canDelete={canDelete} />
			<BanPanel appeal={appeal} />
			{appeal.vote ? <VotePanel vote={appeal.vote} /> : null}
			{isOpenBanAppeal(appeal.status) ? (
				<DecidePanel appeal={appeal} root={root} />
			) : null}
			<ConversationPanel appeal={appeal} />
			<NotesPanel appeal={appeal} />
			<EvidencePanel appeal={appeal} />
			<HistoryPanel appeal={appeal} />
		</div>
	);
}
