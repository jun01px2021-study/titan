"use client";

// The weapons or subtitles of a balance list (#1706): find one, change it, and
// save every change of the draft as one version.
import { balanceBans } from "@hype/contracts/balance/bans";
import { baseWeapon } from "@hype/contracts/balance/base";
import { attributesOf, balanceWeapons } from "@hype/contracts/balance/changes";
import {
	type BalanceAttribute,
	type BalanceListDetail,
	type BalanceListId,
	type BalanceWeapon,
	flipBan,
	isBanList,
	isBanned,
	isTextList,
	LINE_TEXT,
	lineText,
	listItem,
} from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";

import {
	ListTools,
	NoListMatch,
	useListTools,
} from "@/components/admin/kit/list-tools";
import type {
	ListFilter,
	ListSort,
} from "@/components/admin/kit/list-tools-rows";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel } from "@/components/admin/kit/surface";
import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { ConfirmButton } from "@/components/core/confirm-button";
import { countLabel } from "@/lib/format";

import { LoadError, SkeletonRows, useDialogTarget } from "../staff-list-parts";
import { NO_DRAFT, openEdits, withEdit } from "./balance-draft";
import { balanceListQuery } from "./balance-queries";
import { BalanceReview } from "./balance-review";
import { BalanceServers } from "./balance-servers";
import { useBalanceDraft } from "./use-balance-draft";

const BalanceEditor = dynamic(
	() =>
		import("@/components/balance/balance-editor").then((m) => m.BalanceEditor),
	{ ssr: false }
);

const PAGE = 40;

interface WeaponRow extends BalanceWeapon {
	/** Why it is banned; null in a list of values and for an allowed weapon. */
	banReason: string | null;
	/** Differs from the config file. */
	changed: boolean;
	/** Its attributes in the draft; null: not in it. */
	draft: BalanceAttribute[] | null;
}

const FILE_ORDER: ListSort<WeaponRow> = {
	label: "Order of the file",
	value: "file",
};
const SORTS: readonly ListSort<WeaponRow>[] = [
	{
		compare: (a, b) => a.name.localeCompare(b.name, "en"),
		label: "Name",
		value: "name",
	},
	FILE_ORDER,
];
/** Subtitles stay in the order players hear them. */
const LINE_SORTS: readonly ListSort<WeaponRow>[] = [FILE_ORDER];
const FILTERS: readonly ListFilter<WeaponRow>[] = [
	{ label: "Changed", match: (row) => row.changed, value: "changed" },
	{
		label: "In your draft",
		match: (row) => row.draft !== null,
		value: "draft",
	},
];
const BAN_FILTERS: readonly ListFilter<WeaponRow>[] = [
	{ label: "Banned", match: (row) => row.banReason !== null, value: "banned" },
	...FILTERS,
];

const rowText = ({ attributes, keys, name }: WeaponRow) =>
	[
		name,
		...keys,
		...attributes.map((row) => (row.name === LINE_TEXT ? row.value : row.name)),
	].join(" ");

/** What the search box says it finds. */
function searchHint(list: BalanceListId): string {
	if (isTextList(list)) {
		return "Words of the text or an episode";
	}
	return isBanList(list)
		? "Weapon or item number"
		: "Weapon, attribute or item number";
}

function WeaponNow({
	list,
	row: { attributes, banReason, draft },
}: {
	list: BalanceListId;
	row: WeaponRow;
}) {
	if (draft) {
		return <AttributeChanges after={draft} before={attributes} />;
	}
	if (isTextList(list)) {
		return (
			<p className="whitespace-pre-wrap break-words text-sm">
				{lineText(attributes)}
			</p>
		);
	}
	if (isBanList(list)) {
		return (
			<p className="break-words text-muted-foreground text-sm">
				{banReason ?? "Allowed"}
			</p>
		);
	}
	return (
		<dl className="grid gap-y-1 text-sm">
			{attributes.map(({ name, value }) => (
				<div className="flex justify-between gap-3" key={name}>
					<dt className="min-w-0 break-words text-muted-foreground">{name}</dt>
					<dd className="tabular-nums">{value}</dd>
				</div>
			))}
		</dl>
	);
}

function editLabel(
	list: BalanceListId,
	{ attributes, draft }: WeaponRow
): string {
	if (!isBanList(list)) {
		return "Change";
	}
	return isBanned(draft ?? attributes) ? "Allow" : "Ban";
}

function Weapon({
	canEdit,
	list,
	onEdit,
	row,
}: {
	canEdit: boolean;
	list: BalanceListId;
	onEdit: () => void;
	row: WeaponRow;
}) {
	const label = editLabel(list, row);
	return (
		<li className="flex min-w-0 flex-col gap-2 rounded-xl bg-card p-4">
			<div className="flex items-center justify-between gap-3">
				<WeaponTile id={row.id} />
				<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
					<h3 className="min-w-0 break-words font-medium">{row.name}</h3>
					{row.banReason === null ? null : (
						<StatusPill tone="bad">Banned</StatusPill>
					)}
					{row.changed ? <StatusPill tone="accent">Changed</StatusPill> : null}
					{row.draft ? <StatusPill tone="wait">Not saved</StatusPill> : null}
				</div>
				{canEdit ? (
					<Button
						aria-label={`${label} ${row.name}`}
						className="max-sm:h-11"
						onClick={onEdit}
						size="sm"
						variant="outline"
					>
						{label}
					</Button>
				) : null}
			</div>
			<WeaponNow list={list} row={row} />
		</li>
	);
}

function BalanceWeapons({
	canEdit,
	data,
	list,
}: {
	canEdit: boolean;
	data: BalanceListDetail;
	list: BalanceListId;
}) {
	const bans = isBanList(list);
	const item = listItem(list);
	const [draft, setDraft] = useBalanceDraft(list);
	const [limit, setLimit] = useState(PAGE);
	const editor = useDialogTarget<WeaponRow>();
	const review = useDialogTarget<true>();
	const edits = useMemo(
		() => openEdits(list, data.changes, draft),
		[data.changes, draft, list]
	);
	const rows = useMemo<WeaponRow[]>(() => {
		const changed = new Set(data.changes.map(({ id }) => id));
		const reasons = new Map(
			bans
				? balanceBans(list, data.changes).map(({ id, reason }) => [id, reason])
				: []
		);
		const drafts = new Map(edits.map((edit) => [edit.id, edit.attributes]));
		return balanceWeapons(list, data.changes).map((weapon) => ({
			...weapon,
			banReason: reasons.get(weapon.id) ?? null,
			changed: changed.has(weapon.id),
			draft: drafts.get(weapon.id) ?? null,
		}));
	}, [bans, data.changes, edits, list]);
	const { shown, tools } = useListTools({
		filters: bans ? BAN_FILTERS : FILTERS,
		rows,
		sorts: isTextList(list) ? LINE_SORTS : SORTS,
		textOf: rowText,
	});
	const { target } = editor;
	const put = (id: string, attributes: BalanceAttribute[]) =>
		setDraft(withEdit(list, data, draft, { attributes, id }));
	return (
		<>
			{edits.length > 0 ? (
				<Panel
					aria-label="Your draft"
					className="flex flex-wrap items-center justify-between gap-3"
				>
					<p className="text-sm">
						{countLabel(edits.length, item)} changed in this browser. No server
						has it yet.
					</p>
					<div className="flex flex-wrap gap-2">
						<ConfirmButton
							confirmLabel="Drop changes"
							description={`The ${item}s go back to what is live.`}
							destructive
							onConfirm={() => setDraft(NO_DRAFT)}
							size="default"
							title={`Drop the changes to ${countLabel(edits.length, item)}?`}
						>
							Drop
						</ConfirmButton>
						<Button onClick={() => review.show(true)}>Review and save</Button>
					</div>
				</Panel>
			) : null}
			<ListTools
				label={`Search ${item}s`}
				placeholder={searchHint(list)}
				tools={tools}
			/>
			{shown.length === 0 ? (
				<NoListMatch noun={`${item}s`} tools={tools} />
			) : null}
			<ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
				{shown.slice(0, limit).map((row) => (
					<Weapon
						canEdit={canEdit}
						key={row.id}
						list={list}
						onEdit={() =>
							bans
								? put(row.id, flipBan(row.draft ?? row.attributes))
								: editor.show(row)
						}
						row={row}
					/>
				))}
			</ul>
			{shown.length > limit ? (
				<Button onClick={() => setLimit(limit + PAGE)} variant="outline">
					Show more ({shown.length - limit} left)
				</Button>
			) : null}
			{target ? (
				<BalanceEditor
					key={`edit-${editor.id}`}
					list={list}
					live={
						attributesOf(list, data.changes, target.id) ?? target.attributes
					}
					onOpenChange={editor.setOpen}
					onSave={(attributes) => put(target.id, attributes)}
					open={editor.open}
					saveLabel="Put in draft"
					weapon={{
						attributes: target.draft ?? target.attributes,
						id: target.id,
						keys: target.keys,
						name: baseWeapon(list, target.id)?.name ?? target.name,
					}}
				/>
			) : null}
			{review.target ? (
				<BalanceReview
					data={data}
					edits={edits}
					isBehind={draft.base !== data.version}
					key={`review-${review.id}`}
					list={list}
					onOpenChange={review.setOpen}
					onSaved={() => setDraft(NO_DRAFT)}
					open={review.open}
				/>
			) : null}
		</>
	);
}

export function BalanceView({
	canEdit,
	list,
}: {
	canEdit: boolean;
	list: BalanceListId;
}) {
	const { data, error, refetch } = useQuery(balanceListQuery(list));
	if (!data) {
		return error ? (
			<LoadError
				error={error}
				onRetry={() => refetch()}
				title={`Could not load the ${listItem(list)}s`}
			/>
		) : (
			<SkeletonRows className="h-28 rounded-xl" count={6} />
		);
	}
	return (
		<>
			<BalanceServers servers={data.servers} version={data.version} />
			<BalanceWeapons canEdit={canEdit} data={data} list={list} />
		</>
	);
}
