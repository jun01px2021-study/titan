"use client";

// Change your own suggestion (#1825): its values start as they were suggested,
// on top of what the servers have now. Saving starts the vote again.
import { attributesOf, sameAttributes } from "@hype/contracts/balance/changes";
import { isBanList, isTextList } from "@hype/contracts/balance/lists";
import {
	BALANCE_REASON_MAX,
	BALANCE_VOTE_DAYS,
	type BalanceLive,
	type BalanceSuggestion,
	withSuggestion,
} from "@hype/contracts/balance/suggestions";
import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes";
import { BalanceEditor } from "@/components/balance/balance-editor";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

export function EditSuggestionForm({
	live,
	suggestion,
}: {
	live: BalanceLive;
	suggestion: BalanceSuggestion;
}) {
	const {
		after: old,
		before,
		id,
		list,
		reason: oldReason,
		weapon,
	} = suggestion;
	const router = useRouter();
	const now = attributesOf(list, live.changes, weapon.id) ?? before;
	const [after, setAfter] = useState(() => withSuggestion(before, old, now));
	const [reason, setReason] = useState(oldReason);
	// Counts every opening, so the boxes start from the current values.
	const [editor, setEditor] = useState({ id: 0, open: false });
	const save = useMutation({
		mutationFn: () =>
			api.put<BalanceSuggestion>(`/api/balance/suggestions/${id}`, {
				attributes: after,
				base: live.version,
				reason: reason.trim(),
			}),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not save the edit"));
			router.refresh();
		},
		onSuccess: () => {
			toast.success("Saved. The vote started again.");
			router.push(`/workshop/balance/${id}` as Route);
			router.refresh();
		},
	});
	const isSame = sameAttributes(after, old) && reason.trim() === oldReason;
	return (
		<section className="space-y-4 rounded-xl bg-card p-4">
			{isBanList(list) ? null : (
				<Button
					onClick={() => setEditor((last) => ({ id: last.id + 1, open: true }))}
					variant="outline"
				>
					{isTextList(list) ? "Change text" : "Change attributes"}
				</Button>
			)}
			<AttributeChanges after={after} before={now} />
			<div className="space-y-1">
				<Label htmlFor="balance-edit-reason">Why should it change?</Label>
				<Textarea
					id="balance-edit-reason"
					maxLength={BALANCE_REASON_MAX}
					onChange={(event) => setReason(event.target.value)}
					rows={3}
					value={reason}
				/>
				<p className="text-muted-foreground text-xs">
					{reason.length}/{BALANCE_REASON_MAX}
				</p>
			</div>
			<p className="rounded-lg bg-warning/15 px-3 py-2 text-sm">
				Saving clears the votes so far, tells the players who voted and starts
				the {BALANCE_VOTE_DAYS} days again.
			</p>
			<Button
				busy={save.isPending}
				disabled={isSame || reason.trim() === "" || sameAttributes(after, now)}
				onClick={() => save.mutate()}
			>
				Save the edit
			</Button>
			{isBanList(list) ? null : (
				<BalanceEditor
					key={editor.id}
					list={list}
					live={now}
					onOpenChange={(open) => setEditor((last) => ({ ...last, open }))}
					onSave={setAfter}
					open={editor.open}
					saveLabel={isTextList(list) ? "Use this text" : "Use these values"}
					weapon={{
						attributes: after,
						id: weapon.id,
						keys: [],
						name: weapon.name,
					}}
				/>
			)}
		</section>
	);
}
