"use client";

import type {
	ChemistryGrantResult,
	ChemistryTarget,
} from "@hype/contracts/chemistry";
import {
	CHEMISTRY_RARITIES,
	type ChemistryRarity,
} from "@hype/contracts/chemistry-rules";
import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { toastError, useAttemptKey } from "@/components/inventory/hooks";
import { CatalogPick, fromDef } from "@/components/items/picker/catalog-pick";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { api } from "@/lib/api-client";
import { qualityColor } from "@/lib/items";
import { toast } from "@/lib/toast";

const toItem = (t: ChemistryTarget) => fromDef(t.item);

async function searchTargets(q: string) {
	const res = await api.get<{ items: ChemistryTarget[] }>(
		"/api/chemistry/targets",
		{ q }
	);
	return res.items;
}

/** Root: grant a player an unopened Chemistry Set, with a reason. */
export function AdminGrant({ me }: { me: { steamId: string } }) {
	const [steamId, setSteamId] = useState("");
	const [reason, setReason] = useState("");
	const [rarity, setRarity] = useState<ChemistryRarity>("Holy");
	const [target, setTarget] = useState<ChemistryTarget | null>(null);
	const [confirmFor, setConfirmFor] = useState<string | null>(null);
	const attempt = useAttemptKey();
	const grant = useMutation({
		mutationFn: () =>
			api.post<ChemistryGrantResult>(
				"/api/chemistry/admin/grants",
				{
					rarity,
					reason: reason.trim(),
					steamId: steamId.trim(),
					targetItemId: target?.item.itemId,
				},
				{ idempotencyKey: attempt.current() }
			),
		onError: toastError,
		onSuccess: (res) => {
			attempt.reset();
			toast.success(`Granted ${res.recipient.name} a ${res.set.name}.`);
			setTarget(null);
			setReason("");
		},
	});

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (!(steamId.trim() && target && reason.trim().length >= 3)) {
			toast.error("Enter a Steam ID, pick an item and give a reason.");
			return;
		}
		try {
			const who = await api.get<{ name: string; steamId: string }>(
				"/api/commerce/admin/players/resolve",
				{ steamId: steamId.trim() }
			);
			if (who.steamId === me.steamId) {
				toast.error("You cannot grant Chemistry Sets to yourself.");
				return;
			}
			setConfirmFor(who.name || who.steamId);
		} catch (error) {
			toastError(error);
		}
	}

	return (
		<form className="space-y-4" onSubmit={submit}>
			<div className="space-y-2">
				<Label htmlFor="chem-grant-steamid">Steam ID (any format)</Label>
				<Input
					id="chem-grant-steamid"
					onChange={(e) => {
						attempt.reset();
						setSteamId(e.target.value);
					}}
					value={steamId}
				/>
			</div>
			<fieldset className="space-y-2">
				<legend className="font-medium text-sm">Rarity</legend>
				<div className="flex flex-wrap gap-2">
					{CHEMISTRY_RARITIES.map((r) => (
						<Button
							key={r}
							onClick={() => {
								attempt.reset();
								setRarity(r);
							}}
							size="sm"
							type="button"
							variant={r === rarity ? "default" : "outline"}
						>
							<span
								style={{ color: r === rarity ? undefined : qualityColor(r) }}
							>
								{r}
							</span>
						</Button>
					))}
				</div>
			</fieldset>
			<CatalogPick
				description="Search by name for the item the set turns copies into."
				id="chem-grant-item"
				label="Item the set names"
				minSearch={2}
				onPick={(t) => {
					attempt.reset();
					setTarget(t);
				}}
				queryKey={(q) => ["chemistry", "admin-targets", q]}
				search={searchTargets}
				summary={
					target ? (
						<span className="text-sm" style={{ color: qualityColor(rarity) }}>
							{rarity} Chemistry Set: <ColouredText text={target.item.name} />
						</span>
					) : null
				}
				title="Item the set names"
				toItem={toItem}
				value={target}
			/>
			<div className="space-y-2">
				<Label htmlFor="chem-grant-reason">Reason (logged)</Label>
				<Textarea
					id="chem-grant-reason"
					maxLength={500}
					onChange={(e) => setReason(e.target.value)}
					value={reason}
				/>
			</div>
			<Button disabled={grant.isPending} type="submit">
				Grant
			</Button>
			<ConfirmDialog
				confirmLabel="Grant"
				description="The grant is logged with your reason, posted to the staff channel and the player is notified."
				onConfirm={() => grant.mutate()}
				onOpenChange={(open) => (open ? null : setConfirmFor(null))}
				open={confirmFor !== null}
				title={
					confirmFor && target
						? `Grant a ${rarity} Chemistry Set: ${plainText(target.item.name)} to ${confirmFor}?`
						: "Grant a Chemistry Set?"
				}
			/>
		</form>
	);
}
