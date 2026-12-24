"use client";

import {
	ACCOUNT_MOVE_BLOCKER_TEXT,
	type AccountMoveCount,
	type AccountMovePreview,
} from "@hype/contracts/account-moves";

import { formatNumberFull } from "@/lib/format";

import { BalanceAmount, currencyLabel } from "./user-detail-sections";

/** "store_inventory" → "store inventory". */
const collectionLabel = (name: string) => name.replaceAll("_", " ");

const rowsText = ({ capped, count }: AccountMoveCount) =>
	`${formatNumberFull(count)}${capped ? "+" : ""}`;

/** One group of counts, closed until it is opened: there can be many. */
function CountGroup({
	hint,
	rows,
	title,
}: {
	hint: string;
	rows: readonly AccountMoveCount[];
	title: string;
}) {
	if (rows.length === 0) {
		return null;
	}
	const total = rows.reduce((sum, row) => sum + row.count, 0);
	const more = rows.some((row) => row.capped) ? "+" : "";
	return (
		<details className="rounded-lg bg-tint px-3 py-2">
			<summary className="cursor-pointer py-1 font-medium">
				{title}: {formatNumberFull(total)}
				{more} {total === 1 ? "row" : "rows"}
			</summary>
			<p className="text-muted-foreground text-xs">{hint}</p>
			<dl className="mt-2 space-y-1">
				{rows.map((row) => (
					<div className="flex justify-between gap-3" key={row.collection}>
						<dt className="min-w-0 break-words">
							{collectionLabel(row.collection)}
						</dt>
						<dd className="tabular-nums">{rowsText(row)}</dd>
					</div>
				))}
			</dl>
		</details>
	);
}

const PROVIDER_LABELS: Record<string, string> = {
	discord: "Discord",
	github: "GitHub",
};

/** True when the player has a way in besides Steam, or apps or sites. */
export const hasOtherSignIns = ({ signIns }: AccountMovePreview): boolean =>
	signIns.email !== null ||
	signIns.links.length > 0 ||
	signIns.apps.length > 0 ||
	signIns.sites > 0;

/** The ways to sign in a move leaves on the player's account. */
function OtherSignIns({ preview }: { preview: AccountMovePreview }) {
	if (!hasOtherSignIns(preview)) {
		return null;
	}
	const { apps, email, links, sites } = preview.signIns;
	return (
		<div className="rounded-lg bg-tint px-3 py-2">
			<p className="font-medium">Also linked to the player's account</p>
			<dl className="mt-1 space-y-1">
				{email ? (
					<div className="flex justify-between gap-3">
						<dt>Email</dt>
						<dd className="min-w-0 break-all text-right">{email}</dd>
					</div>
				) : null}
				{links.map(({ provider, username }) => (
					<div className="flex justify-between gap-3" key={provider}>
						<dt>{PROVIDER_LABELS[provider] ?? provider}</dt>
						<dd className="min-w-0 break-all text-right">
							{username ?? "Linked"}
						</dd>
					</div>
				))}
				{apps.length > 0 ? (
					<div className="flex justify-between gap-3">
						<dt>Their own apps</dt>
						<dd className="min-w-0 break-words text-right">
							{apps.join(", ")}
						</dd>
					</div>
				) : null}
				{sites > 0 ? (
					<div className="flex justify-between gap-3">
						<dt>Sites with Login with Titan</dt>
						<dd className="tabular-nums">{formatNumberFull(sites)}</dd>
					</div>
				) : null}
			</dl>
		</div>
	);
}

/** Why the move is refused, by account. */
function Problems({ preview }: { preview: AccountMovePreview }) {
	const { blockers, clashes, ready } = preview;
	if (ready) {
		return null;
	}
	return (
		<div className="rounded-xl bg-destructive/12 p-3" role="alert">
			<p className="font-semibold text-destructive">
				This move is not possible yet
			</p>
			<ul className="mt-1 list-disc space-y-1 pl-4">
				{blockers.map(({ code, side }) => (
					<li key={`${side}:${code}`}>
						{side === "from" ? "Player's account" : "New Steam account"}:{" "}
						{ACCOUNT_MOVE_BLOCKER_TEXT[code]}
					</li>
				))}
				{clashes.map((row) => (
					<li key={row.collection}>
						New Steam account: already has {collectionLabel(row.collection)} (
						{rowsText(row)}). Nothing is merged.
					</li>
				))}
			</ul>
		</div>
	);
}

/** What a move to another Steam account would do, before it is confirmed. */
export function MovePreview({ preview }: { preview: AccountMovePreview }) {
	const { balances, kept, leftBehind, moves, target } = preview;
	const held = Object.entries(balances).filter(([, amount]) => amount !== 0);
	return (
		<div className="space-y-3 text-sm">
			<p className="break-words">
				New Steam account: <span className="font-semibold">{target.name}</span>
			</p>
			<Problems preview={preview} />
			<div className="rounded-lg bg-tint px-3 py-2">
				<p className="font-medium">Balances that stay with the player</p>
				{held.length > 0 ? (
					<dl className="mt-1 space-y-1">
						{held.map(([currency, amount]) => (
							<div className="flex justify-between gap-3" key={currency}>
								<dt>{currencyLabel(currency)}</dt>
								<dd className="tabular-nums">
									<BalanceAmount amount={amount} currency={currency} />
								</dd>
							</div>
						))}
					</dl>
				) : (
					<p className="text-muted-foreground">None.</p>
				)}
			</div>
			<OtherSignIns preview={preview} />
			<CountGroup
				hint="Items, progress, posts and history. They stay with the player on the new Steam account."
				rows={moves}
				title="Moves with the player"
			/>
			<CountGroup
				hint="Payments and staff logs keep the old SteamID64, as they were written."
				rows={kept}
				title="Keeps the old SteamID64"
			/>
			<CountGroup
				hint="From the first sign-in with the new Steam account. It stays on the locked account."
				rows={leftBehind}
				title="Left on the locked account"
			/>
		</div>
	);
}
