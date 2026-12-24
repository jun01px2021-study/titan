"use client";

import { hasRole } from "@hype/auth/role-rank";
import type { EmoteItem } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useMutation } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { roleOf } from "@/lib/staff-role";
import { toast } from "@/lib/toast";

import { EmoteCell, Section, Submitter, When } from "./emote-cells";

/**
 * Emotes that wait for approval (#529): the viewer's own, which they can take
 * back, or for staff all of them, to approve or to reject with a reason.
 */
export function WaitingEmotes({
	deleting,
	items,
	onDecided,
	onDelete,
	words,
}: {
	deleting: boolean;
	items: EmoteItem[];
	onDecided: () => void;
	onDelete: (id: string) => void;
	/** Searched words, marked in the names and descriptions. */
	words: readonly string[];
}) {
	const { data: me } = useMe();
	const staff = hasRole(roleOf(me), "mod");
	// No reason: approved.
	const decide = useMutation({
		mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
			reason === undefined
				? api.post(`/api/chat/emotes/${id}/approve`)
				: api.post(`/api/chat/emotes/${id}/reject`, { reason }),
		onError: (error) => toast.error(error.message),
		// Also after an error: other staff may have decided on it.
		onSettled: onDecided,
		onSuccess: (_data, { reason }) => {
			toast.success(
				reason === undefined ? "Emote approved." : "Emote rejected."
			);
		},
	});
	const decision = (emote: EmoteItem) => (
		<div className="flex justify-end gap-2">
			<Button
				aria-label={`Approve ${emote.name}`}
				busy={decide.isPending}
				onClick={() => decide.mutate({ id: emote.id })}
				size="sm"
			>
				Approve
			</Button>
			<ReasonDialog
				confirmLabel="Reject"
				description="The player reads this reason, and the emote is deleted."
				destructive
				onConfirm={(reason) => decide.mutate({ id: emote.id, reason })}
				title={`Reject :${emote.name}:?`}
				trigger={
					<Button
						aria-label={`Reject ${emote.name}`}
						busy={decide.isPending}
						size="sm"
						variant="secondary"
					/>
				}
			>
				Reject
			</ReasonDialog>
		</div>
	);
	const takeBack = (emote: EmoteItem) => (
		<Button
			aria-label={`Delete ${emote.name}`}
			disabled={deleting}
			onClick={() => onDelete(emote.id)}
			size="icon-xs"
			title="Delete"
			variant="ghost"
		>
			<XIcon />
		</Button>
	);
	return (
		<Section title={`Waiting for approval (${items.length})`}>
			{staff ? null : (
				<p className="px-3 pt-3 text-muted-foreground text-sm">
					Only you and staff see these. They work once staff approve them.
				</p>
			)}
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Emote</TableHead>
						{staff ? <TableHead>Submitter</TableHead> : null}
						<TableHead>Created</TableHead>
						<TableHead>
							<span className="sr-only">Actions</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.map((emote) => (
						<TableRow key={emote.id}>
							<TableCell>
								<EmoteCell emote={emote} words={words} />
							</TableCell>
							{staff ? (
								<TableCell>
									<Submitter emote={emote} />
								</TableCell>
							) : null}
							<TableCell>
								<When iso={emote.createdAt} />
							</TableCell>
							<TableCell className="text-right">
								{staff ? decision(emote) : takeBack(emote)}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</Section>
	);
}
