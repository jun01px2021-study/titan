"use client";

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { FilterChips } from "@/components/admin/kit/controls";
import { staffPlayerHref } from "@/components/admin/kit/person";
import { AmountPicker } from "@/components/admin/pickers/amount-picker";
import {
	type PickedPlayer,
	PlayerField,
	PlayerSummary,
	playerBalancesKey,
} from "@/components/admin/pickers/player-field";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyText } from "@/components/core/currency-amount";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { toastError } from "../use-api-error";
import { buildGrant, GRANT_KINDS, GRANTS, type GrantKind } from "./grant-rules";

const PAID_PRESETS = [{ label: "Free", value: "0" }] as const;

type Ready = Exclude<ReturnType<typeof buildGrant>, { invalid: string }>;

interface Pending {
	built: Ready;
	kind: GrantKind;
	player: PickedPlayer;
}

/**
 * "Give to a player": pick the player once (with what they have now), then
 * Titan+, gems, credits or giveaway gems from presets. A confirm step shows
 * who gets what; the grant lands in the staff log.
 */
export function GrantPanel() {
	const queryClient = useQueryClient();
	const router = useRouter();
	const attempt = useAttemptKey();
	const [player, setPlayer] = useState<PickedPlayer | null>(null);
	const [kind, setKind] = useState<GrantKind>("plus");
	const [amount, setAmount] = useState("");
	const [paid, setPaid] = useState("0");
	const [pending, setPending] = useState<Pending | null>(null);
	const [confirming, setConfirming] = useState(false);
	const spec = GRANTS[kind];

	const mutation = useMutation({
		mutationFn: ({ built, kind: k }: Pending) =>
			api.post(GRANTS[k].endpoint, built.body, {
				idempotencyKey: attempt.keyFor(built.body),
			}),
		onError: (e) => {
			attempt.settle(e);
			toastError(e);
		},
		onSuccess: (_res, { built, player: who }) => {
			attempt.reset();
			setAmount("");
			setPaid("0");
			queryClient.invalidateQueries({
				queryKey: playerBalancesKey(who.steamId),
			});
			toast.success(`${who.name || who.steamId} got ${built.what}`, {
				action: {
					label: "Open player",
					onClick: () => router.push(staffPlayerHref(who.id)),
				},
				description: "Saved in the staff log.",
			});
		},
	});

	const onSubmit = (e: FormEvent) => {
		e.preventDefault();
		const built = buildGrant(kind, { amount, paid }, player?.steamId ?? null);
		if ("invalid" in built) {
			toast.error(built.invalid);
			return;
		}
		if (player) {
			setPending({ built, kind, player });
			setConfirming(true);
		}
	};

	return (
		<Card>
			<form onSubmit={onSubmit}>
				<CardHeader>
					<CardTitle>Give to a player</CardTitle>
					<CardDescription>
						Titan+, gems, credits or giveaway gems. You confirm before anything
						is given.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5 py-4">
					<PlayerField onChange={setPlayer} value={player} />
					<fieldset className="space-y-1.5">
						<legend className="mb-1.5 font-medium text-sm">What to give</legend>
						<FilterChips
							label="What to give"
							onChange={(next) => {
								setKind(next);
								setAmount("");
							}}
							options={GRANT_KINDS.map((k) => ({
								label: GRANTS[k].tab,
								value: k,
							}))}
							value={kind}
						/>
					</fieldset>
					<div className="grid gap-5 md:grid-cols-2">
						<AmountPicker
							decimal={spec.dollars}
							key={kind}
							label={spec.amountLabel}
							onChange={setAmount}
							otherLabel={spec.dollars ? "Other amount" : "Other"}
							prefix={spec.dollars ? "$" : undefined}
							presets={spec.amountPresets}
							value={amount}
						/>
						{kind === "plus" ? (
							<AmountPicker
								decimal
								label="They paid"
								onChange={setPaid}
								otherLabel="Paid SG$"
								prefix="$"
								presets={PAID_PRESETS}
								value={paid}
							/>
						) : null}
					</div>
					<p className="text-muted-foreground text-xs">{spec.note}</p>
				</CardContent>
				<CardFooter>
					<Button busy={mutation.isPending} type="submit">
						{spec.submit}
					</Button>
				</CardFooter>
			</form>
			<ConfirmDialog
				body={
					pending ? (
						<div className="space-y-3">
							<PlayerSummary
								change={pending.built.change}
								player={pending.player}
							/>
							<p className="text-sm">
								Gets{" "}
								<span className="font-medium">
									<CurrencyText>{pending.built.what}</CurrencyText>
								</span>
								.
							</p>
						</div>
					) : null
				}
				confirmLabel={pending ? GRANTS[pending.kind].submit : spec.submit}
				description="Check the player and the amount. This cannot be undone here."
				onConfirm={() => {
					if (pending) {
						mutation.mutate(pending);
					}
				}}
				onOpenChange={setConfirming}
				open={confirming}
				title={pending ? `${GRANTS[pending.kind].title}?` : ""}
			/>
		</Card>
	);
}
