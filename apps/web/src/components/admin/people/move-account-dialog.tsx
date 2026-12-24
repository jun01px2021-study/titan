"use client";

import {
	type AccountMovePreview,
	type AccountMoveResult,
	accountMovePreviewQuerySchema,
} from "@hype/contracts/account-moves";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { hasOtherSignIns, MovePreview } from "./move-account-preview";

const TARGET_FIELD = "move-account-target";
const CONFIRM_FIELD = "move-account-confirm";
const REASON_FIELD = "move-account-reason";

/**
 * Move a player to another Steam account (#246), root only: first the new
 * SteamID64, which shows what would happen and what is in the way, then the
 * same SteamID64 again and a reason. On a phone it is a bottom drawer.
 */
export function MoveAccountDialog({
	name,
	onDone,
	onOpenChange,
	open,
	userId,
}: {
	name: string;
	onDone: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	userId: string;
}) {
	const attempt = useAttemptKey();
	const form = useFormErrors();
	const [target, setTarget] = useState("");
	const [confirm, setConfirm] = useState("");
	const [reason, setReason] = useState("");
	const [stolen, setStolen] = useState(false);
	const parsed = accountMovePreviewQuerySchema.safeParse({ to: target });
	const to = parsed.success ? parsed.data.to : null;
	const preview = useQuery({
		enabled: open && to !== null,
		gcTime: 0,
		queryFn: () =>
			api.get<AccountMovePreview>(`/api/admin/users/${userId}/move/preview`, {
				to: to ?? "",
			}),
		queryKey: ["admin", "user", userId, "move", to],
		retry: false,
		staleTime: 0,
	});
	const ready = preview.data?.ready === true;
	const offerRemoval =
		preview.data !== undefined && ready && hasOtherSignIns(preview.data);
	const move = useMutation({
		mutationFn: () => {
			const body = {
				confirm: confirm.trim(),
				reason: reason.trim(),
				removeSignIns: offerRemoval && stolen,
				toSteamId: to,
			};
			return api.post<AccountMoveResult>(
				`/api/admin/users/${userId}/move`,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			);
		},
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			// Something may have changed since the preview: show it as it is now.
			preview.refetch();
		},
		onSuccess: (res) => {
			attempt.reset();
			toast.success(
				res.repeated
					? `${name} was already moved to this Steam account`
					: `${name} is on the new Steam account`,
				{ description: "The old account is locked." }
			);
			onOpenChange(false);
			onDone();
		},
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() => {
							if (ready) {
								move.mutate();
							}
						},
						() => ({
							[CONFIRM_FIELD]:
								!ready || confirm.trim() === to
									? null
									: "Type the new SteamID64 again.",
							[REASON_FIELD]:
								!ready || reason.trim().length >= MIN_REASON_LENGTH
									? null
									: "Give a reason for the audit log.",
							[TARGET_FIELD]: to ? null : "Enter the new account's SteamID64.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>Move {name} to another Steam account</DialogTitle>
						<DialogDescription>
							Items, balances and progress go with the player. The old account
							is signed out and locked for good. This cannot be undone here.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={TARGET_FIELD}>New SteamID64</FieldLabel>
						<Input
							autoComplete="off"
							className="tabular-nums"
							id={TARGET_FIELD}
							inputMode="numeric"
							maxLength={20}
							onChange={(e) => {
								setTarget(e.target.value);
								setConfirm("");
								setStolen(false);
								form.clear(TARGET_FIELD);
							}}
							value={target}
							{...form.invalid(TARGET_FIELD)}
						/>
						{form.error(TARGET_FIELD)}
						<FieldDescription>
							The player must have signed in with it once. They set their trade
							link again after the move.
						</FieldDescription>
					</Field>
					<div aria-live="polite">
						{to && preview.isFetching && !preview.data ? (
							<p className="text-muted-foreground text-sm">
								Checking both accounts…
							</p>
						) : null}
						{to && preview.isError ? (
							<p className="text-destructive text-sm" role="alert">
								{errorMessage(preview.error)}
							</p>
						) : null}
						{to && preview.data && !preview.isError ? (
							<MovePreview preview={preview.data} />
						) : null}
					</div>
					{offerRemoval ? (
						<Label className="flex items-start gap-2.5 rounded-lg bg-tint p-3 font-normal">
							<Checkbox
								checked={stolen}
								className="mt-0.5"
								onCheckedChange={(checked) => setStolen(checked === true)}
							/>
							<span className="leading-snug">
								The old Steam account was stolen
								<span className="block text-muted-foreground text-xs">
									Also removes the email address, linked accounts and sites
									above, and closes the player's apps until they make a new
									secret. Other sites may keep them signed in: this cannot end
									that.
								</span>
							</span>
						</Label>
					) : null}
					{ready ? (
						<>
							<Field>
								<FieldLabel htmlFor={CONFIRM_FIELD}>
									Type the new SteamID64 again
								</FieldLabel>
								<Input
									autoComplete="off"
									className="tabular-nums"
									id={CONFIRM_FIELD}
									inputMode="numeric"
									maxLength={20}
									onChange={(e) => {
										setConfirm(e.target.value);
										form.clear(CONFIRM_FIELD);
									}}
									value={confirm}
									{...form.invalid(CONFIRM_FIELD)}
								/>
								{form.error(CONFIRM_FIELD)}
							</Field>
							<Field>
								<FieldLabel htmlFor={REASON_FIELD}>Reason</FieldLabel>
								<Textarea
									id={REASON_FIELD}
									maxLength={500}
									onChange={(e) => {
										setReason(e.target.value);
										form.clear(REASON_FIELD);
									}}
									rows={3}
									value={reason}
									{...form.invalid(REASON_FIELD)}
								/>
								{form.error(REASON_FIELD)}
							</Field>
						</>
					) : null}
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							busy={move.isPending}
							disabled={!ready}
							type="submit"
							variant="destructive"
						>
							Move and lock the old account
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
