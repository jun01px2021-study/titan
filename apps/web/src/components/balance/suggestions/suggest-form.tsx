"use client";

// Suggest a change of one weapon or subtitle (#1706): pick it, change it, see
// old and new side by side and what others suggest for it, say why. In a list
// of bans the pick is the change: a ban, or the end of one.
import {
	attributesOf,
	balanceWeapons,
	sameAttributes,
} from "@hype/contracts/balance/changes";
import {
	type BalanceAttribute,
	type BalanceListId,
	type BalanceWeapon,
	flipBan,
	isBanList,
	isTextList,
	listItem,
} from "@hype/contracts/balance/lists";
import {
	BALANCE_REASON_MAX,
	type BalanceLive,
	type BalanceSuggestion,
	type BalanceSuggestionPage,
	suggestionKey,
} from "@hype/contracts/balance/suggestions";
import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes";
import { BalanceEditor } from "@/components/balance/balance-editor";
import { BalanceListSelect } from "@/components/balance/list-select";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { api, errorMessage } from "@/lib/api-client";
import { statLines, statWords } from "@/lib/balance/stat-words";
import { toast } from "@/lib/toast";

import { SuggestionStatus } from "./suggestion-parts";
import { suggestHref } from "./vote-links";

const SearchPicker = dynamic(
	() =>
		import("@/components/mvm/options/search-picker").then(
			(m) => m.SearchPicker<BalanceWeapon>
		),
	{ ssr: false }
);

const suggestionHref = (id: string) => `/workshop/balance/${id}` as Route;

/** Without the item number: the search finds it, players do not need it. */
const rowOf = (list: BalanceListId) => {
	const isPlain = isBanList(list) || isTextList(list);
	return ({ attributes, name }: BalanceWeapon) => ({
		group: "",
		label: name,
		means: isPlain ? attributes.map(statWords).join(" · ") : undefined,
		name,
		stats: isPlain ? undefined : statLines(attributes),
	});
};

const iconOf = ({ id }: BalanceWeapon) => (
	<WeaponTile className="size-10" id={id} />
);

/** What the search for one says, by what the list is. */
const PICK = {
	bans: {
		description: "Search by the weapon's name.",
		placeholder: "Huntsman, Direct Hit…",
	},
	stats: {
		description: "Search by the weapon's name or by what it does.",
		placeholder: "Scattergun, fire rate…",
	},
	text: {
		description: "Search by the words in it or by its episode.",
		placeholder: "A few words of the text, Episode 10b…",
	},
};

function pickWords(list: BalanceListId) {
	if (isTextList(list)) {
		return PICK.text;
	}
	return isBanList(list) ? PICK.bans : PICK.stats;
}

/** What waits for votes or staff on this weapon. */
function useOthers(list: BalanceListId, weapon: string) {
	return useQuery({
		queryFn: async () => {
			const [open, passed] = await Promise.all(
				(["open", "passed"] as const).map((view) =>
					api.get<BalanceSuggestionPage>(`/api/balance/${list}/suggestions`, {
						view,
						weapon,
					})
				)
			);
			return [...(open?.items ?? []), ...(passed?.items ?? [])];
		},
		queryKey: ["balance", list, "suggestions", weapon],
	});
}

function Others({
	items,
	list,
	same,
}: {
	items: readonly BalanceSuggestion[];
	list: BalanceListId;
	same: BalanceSuggestion | undefined;
}) {
	return (
		<section className="space-y-2 rounded-xl bg-card p-4">
			<h2 className="font-semibold text-sm">
				Suggested for this {listItem(list)} already
			</h2>
			<ul className="grid gap-2">
				{items.map((item) => (
					<li
						className={
							item.id === same?.id
								? "space-y-2 rounded-lg bg-warning/15 p-3"
								: "space-y-2 rounded-lg bg-tint p-3"
						}
						key={item.id}
					>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<SuggestionStatus status={item.status} />
							<Link
								className={buttonVariants({ size: "sm", variant: "outline" })}
								href={suggestionHref(item.id)}
							>
								Open
							</Link>
						</div>
						<AttributeChanges after={item.after} before={item.before} />
					</li>
				))}
			</ul>
		</section>
	);
}

/** Old and new of the picked weapon, the reason and the button. */
function Suggestion({
	after,
	list,
	onEdit,
	version,
	weapon,
}: {
	after: readonly BalanceAttribute[];
	list: BalanceListId;
	/** Null where there is nothing to edit. */
	onEdit: (() => void) | null;
	version: number;
	weapon: BalanceWeapon;
}) {
	const router = useRouter();
	const [reason, setReason] = useState("");
	const others = useOthers(list, weapon.id);
	const isChanged = !sameAttributes(weapon.attributes, after);
	const key = suggestionKey(weapon.id, weapon.attributes, after);
	const same = isChanged
		? others.data?.find(
				(item) => suggestionKey(weapon.id, item.before, item.after) === key
			)
		: undefined;
	const suggest = useMutation({
		mutationFn: () =>
			api.post<BalanceSuggestion>(`/api/balance/${list}/suggestions`, {
				attributes: after,
				base: version,
				id: weapon.id,
				reason: reason.trim(),
			}),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not send the suggestion"));
			// New live values, or the same change by somebody else.
			router.refresh();
			others.refetch().catch(() => undefined);
		},
		onSuccess: ({ id }) => {
			toast.success("Your suggestion is open to votes.");
			router.push(suggestionHref(id));
		},
	});
	return (
		<>
			<section className="space-y-4 rounded-xl bg-card p-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="flex min-w-0 items-center gap-3">
						<WeaponTile id={weapon.id} />
						<h2 className="min-w-0 break-words font-semibold">{weapon.name}</h2>
					</div>
					{onEdit ? (
						<Button onClick={onEdit} variant="outline">
							{isTextList(list) ? "Change text" : "Change attributes"}
						</Button>
					) : null}
				</div>
				{isChanged ? (
					<AttributeChanges after={after} before={weapon.attributes} />
				) : (
					<p className="text-muted-foreground text-sm">
						Nothing is changed yet.
					</p>
				)}
				{same ? (
					<p
						className="rounded-lg bg-warning/15 px-3 py-2 text-sm"
						role="status"
					>
						Somebody suggested this change already.{" "}
						<Link className="underline" href={suggestionHref(same.id)}>
							Open that suggestion
						</Link>
					</p>
				) : null}
				<div className="space-y-1">
					<Label htmlFor="balance-reason">Why should it change?</Label>
					<Textarea
						id="balance-reason"
						maxLength={BALANCE_REASON_MAX}
						onChange={(event) => setReason(event.target.value)}
						rows={3}
						value={reason}
					/>
					<p className="text-muted-foreground text-xs">
						{reason.length}/{BALANCE_REASON_MAX}
					</p>
				</div>
				<Button
					busy={suggest.isPending}
					disabled={!isChanged || Boolean(same) || reason.trim() === ""}
					onClick={() => suggest.mutate()}
				>
					Open it to votes
				</Button>
			</section>
			{others.data?.length ? (
				<Others items={others.data} list={list} same={same} />
			) : null}
		</>
	);
}

export function SuggestForm({
	list,
	live,
	weaponId,
}: {
	list: BalanceListId;
	live: BalanceLive;
	/** The weapon to start with. */
	weaponId: string | null;
}) {
	const router = useRouter();
	const bans = isBanList(list);
	const item = listItem(list);
	const title = `Pick a ${item}`;
	const weapons = useMemo(
		() => balanceWeapons(list, live.changes),
		[list, live.changes]
	);
	const [picked, setPicked] = useState(weaponId);
	const [edited, setEdited] = useState<BalanceAttribute[] | null>(null);
	const [picking, setPicking] = useState(false);
	// Counts every opening, so the boxes start from the current values.
	const [editor, setEditor] = useState({ id: 0, open: false });
	const edit = () => setEditor(({ id }) => ({ id: id + 1, open: true }));
	const index = useMemo(
		() =>
			searchIndex(weapons, ({ attributes, keys, name }) => ({
				label: name,
				name,
				words: [
					...keys,
					...attributes.flatMap((row) => [row.name, statWords(row)]),
				].join(" "),
			})),
		[weapons]
	);
	const toRow = useMemo(() => rowOf(list), [list]);
	const weapon = weapons.find(({ id }) => id === picked);
	const now = weapon?.attributes ?? [];
	const after = bans ? flipBan(now) : (edited ?? now);
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<BalanceListSelect
					list={list}
					onPick={(next) => router.replace(suggestHref(next))}
				/>
				<Button
					onClick={() => setPicking(true)}
					variant={weapon ? "outline" : "default"}
				>
					{`Pick ${weapon ? "another" : "a"} ${item}`}
				</Button>
			</div>
			{weapon ? (
				<>
					<Suggestion
						after={after}
						key={weapon.id}
						list={list}
						onEdit={bans ? null : edit}
						version={live.version}
						weapon={weapon}
					/>
					{bans ? null : (
						<BalanceEditor
							key={`edit-${editor.id}`}
							list={list}
							live={
								attributesOf(list, live.changes, weapon.id) ?? weapon.attributes
							}
							onOpenChange={(open) => setEditor({ ...editor, open })}
							onSave={setEdited}
							open={editor.open}
							saveLabel={
								isTextList(list) ? "Use this text" : "Use these values"
							}
							weapon={{ ...weapon, attributes: after }}
						/>
					)}
				</>
			) : null}
			{picking ? (
				<SearchPicker
					{...pickWords(list)}
					iconOf={iconOf}
					index={index}
					onOpenChange={setPicking}
					onPick={({ id }) => {
						setPicked(id);
						setEdited(null);
						if (!bans) {
							edit();
						}
					}}
					open
					rowOf={toRow}
					title={title}
				/>
			) : null}
		</div>
	);
}
