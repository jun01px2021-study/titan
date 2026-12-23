"use client";

// The TF2 builder: pick a class, dress it from every TF2 item or fetch what
// the player has equipped in TF2, give each item its skin, wear, killstreak,
// spells and any unusual effect, paint the cosmetics, pick a taunt, save it to
// the account, wear it on Titan's servers and share the link. Works signed
// out: the loadout lives in the address, and only saving needs an account. The
// merc stays in view on wide screens while the backpack scrolls beside it,
// in RED or BLU: the team paints leave their own colour on each side.

import { onlyOnTitan } from "@hype/contracts/tf2-items/look";
import {
	type ClassCatalog,
	catalogItem,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { ClapperboardIcon, LinkIcon, RotateCcwIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import { SkeletonOf } from "@/components/site/skullet";
import { TeamToggle } from "@/components/tf2-scene/screen/team-toggle";
import { useMe } from "@/hooks/use-me";
import { toast } from "@/lib/toast";

import { Backpack } from "./backpack";
import { SAMPLE_CATALOG } from "./backpack-sample";
import { ClassPicker } from "./class-picker";
import { ItemLookFields } from "./item-look/item-look";
import {
	isCosmeticSlot,
	isWeaponSlot,
	type Kit,
	type KitItem,
	lookOf,
	mercSpec,
	notDrawn,
	type SlotId,
	slotAt,
	slotKind,
	slotsFor,
	starterKit,
	withLook,
} from "./loadout-kit";
import { filmHref, type LoadoutLink, MAX_LOADOUT_NAME } from "./loadout-link";
import { LoadoutSlots } from "./loadout-slots";
import { loadoutHref, OpenedBy, SaveLoadout } from "./loadouts/save-loadout";
import { useOpenedLoadout } from "./loadouts/use-opened-loadout";
import { MercPoster } from "./merc-poster";
import { PaintRow } from "./paint-row";
import { LoadoutRandomizer } from "./randomize/loadout-randomizer";
import { rememberLoadout } from "./recent-loadouts";
import { SpellFields } from "./spell-fields";
import { FetchLoadout } from "./steam-loadout/fetch-loadout";
import { useSteamLoadout } from "./steam-loadout/use-steam-loadout";
import { useKitCatalog } from "./use-catalog";
import { useTf2Loadout } from "./use-tf2-loadout";

/* Signed in only, and they bring the item picker: chunks of their own. */
const KeptWeapons = dynamic(
	() => import("./kept-weapons").then((m) => m.KeptWeapons),
	{ ssr: false }
);
/* Only a picked weapon has a killstreak. */
const KillstreakFields = dynamic(
	() => import("./killstreak-fields").then((m) => m.KillstreakFields),
	{ ssr: false }
);

async function copyLink(loadout: LoadoutLink) {
	rememberLoadout(loadout);
	try {
		await navigator.clipboard.writeText(window.location.href);
		toast.success("Link copied. Anyone who opens it sees this merc.");
	} catch {
		toast.error(
			"Your browser didn't let the page copy. Copy the address bar instead."
		);
	}
}

const NAME_ERROR_ID = "tf2-loadout-name-error";

export function Tf2Builder() {
	const { loadout, open, reset, setClass, setHeld, setName, setSlot, setTeam } =
		useTf2Loadout();
	const { data: me } = useMe();
	const team = loadout.team ?? "red";
	const opened = useOpenedLoadout(open);
	const steam = useSteamLoadout({ loadout, open, setClass });
	const { catalog, state, taunts } = useKitCatalog(loadout.cls);
	const [opening, setAt] = useState<SlotId>("primary");
	const nameField = useRef<HTMLInputElement>(null);
	// Save was pressed with no name: the field says so until one is typed.
	const [nameMissing, setNameMissing] = useState(false);
	// What the class wears now: its own picks, or what it walked in with.
	const kit = loadout.kit ?? (catalog ? starterKit(catalog, loadout.cls) : {});
	// No taunt slot while no list of taunts is out, unless the link has one.
	const hasTaunts = taunts !== "none" || kit.taunt !== undefined;
	const slots = slotsFor(loadout.cls, kit, hasTaunts);
	const at = slotAt(slots, opening);
	const spec = mercSpec(
		catalog,
		loadout.cls,
		loadout.kit,
		loadout.held,
		loadout.effect,
		team
	);
	// The taunt slot waits for the list of taunts, the others don't.
	const listState = at === "taunt" && state === "ready" ? taunts : state;

	return (
		<div className="space-y-5">
			<ClassPicker at={loadout.cls} onPick={steam.pickClass} />
			<div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
				<div className="space-y-2 self-start lg:sticky lg:top-6">
					<MercPoster name={loadout.name} spec={spec} />
					<TeamToggle
						className="justify-center"
						onChange={setTeam}
						team={team}
					/>
					<NotDrawn catalog={catalog} kit={kit} />
				</div>
				<div className="min-w-0 space-y-5">
					<FetchLoadout
						backTo={loadoutHref(loadout, opened.detail?.slug)}
						cls={loadout.cls}
						steam={steam}
					/>
					<div className="flex flex-wrap items-center gap-2">
						<Input
							aria-describedby={nameMissing ? NAME_ERROR_ID : undefined}
							aria-invalid={nameMissing}
							aria-label="Loadout name"
							className="min-w-0 flex-1 basis-full sm:basis-56"
							maxLength={MAX_LOADOUT_NAME}
							onChange={(event) => {
								setNameMissing(false);
								setName(event.target.value);
							}}
							placeholder="Name this loadout"
							ref={nameField}
							value={loadout.name}
						/>
						{nameMissing ? (
							<p
								className="order-last basis-full font-medium text-destructive text-sm"
								id={NAME_ERROR_ID}
								role="alert"
							>
								Name it first.
							</p>
						) : null}
						<SaveLoadout
							catalog={catalog}
							loadout={loadout}
							onNameMissing={() => {
								setNameMissing(true);
								nameField.current?.focus();
							}}
							opened={opened}
						/>
						<LoadoutRandomizer
							backTo={loadoutHref(loadout, opened.detail?.slug)}
							catalog={catalog}
							className="flex-1 sm:flex-none"
							kit={kit}
							loadout={loadout}
							open={open}
						/>
						<Button
							className="flex-1 sm:flex-none"
							onClick={() => copyLink(loadout)}
							variant="secondary"
						>
							<LinkIcon aria-hidden />
							Copy link
						</Button>
						<Button
							className="flex-1 sm:flex-none"
							nativeButton={false}
							render={
								<Link
									href={filmHref(loadout) as Route}
									onClick={() => rememberLoadout(loadout)}
									prefetch={false}
								/>
							}
							variant="secondary"
						>
							<ClapperboardIcon aria-hidden />
							Film it
						</Button>
						<Button
							className="flex-1 sm:flex-none"
							disabled={!loadout.kit}
							onClick={() => {
								steam.forget();
								reset();
							}}
							variant="secondary"
						>
							<RotateCcwIcon aria-hidden />
							Start over
						</Button>
					</div>
					<OpenedBy loadout={loadout} opened={opened} />
					<LoadoutSlots
						at={at}
						catalog={catalog}
						held={slotAt(slots, loadout.held)}
						kit={kit}
						onOpen={(slot) => {
							setAt(slot);
							if (isWeaponSlot(slot)) {
								setHeld(slot);
							}
						}}
						slots={slots}
						team={team}
					/>
					<SkeletonOf
						data={listState === "loading" ? null : catalog}
						error={
							listState === "failed" ? <CatalogFailed slot={at} /> : undefined
						}
						label="Opening the backpack"
						sample={SAMPLE_CATALOG}
					>
						{(items, isSample) => (
							<div className="space-y-5">
								<Backpack
									catalog={items}
									key={`${loadout.cls}-${at}`}
									onPick={(next) => setSlot(items, at, next)}
									pick={isSample ? undefined : kit[at]}
									slot={at}
									team={team}
								/>
								<PickDetails
									catalog={items}
									cls={loadout.cls}
									onChange={(next) => setSlot(items, at, next)}
									pick={isSample ? undefined : kit[at]}
									slot={at}
									team={team}
								/>
								{me && isWeaponSlot(at) && !isSample ? (
									<KeptWeapons
										cls={loadout.cls}
										key={`${loadout.cls}-${at}-kept`}
										slot={at}
									/>
								) : null}
							</div>
						)}
					</SkeletonOf>
				</div>
			</div>
		</div>
	);
}

/** What the open slot's item can have: its skin, wear and effect, the
 * killstreak of a weapon, its spells, and the paint of a cosmetic. */
function PickDetails({
	catalog,
	cls,
	onChange,
	pick,
	slot,
	team,
}: {
	catalog: ClassCatalog;
	cls: TfClass;
	onChange: (next: KitItem) => void;
	/** Undefined while the slot is empty. */
	pick: KitItem | undefined;
	slot: SlotId;
	team: TeamId;
}) {
	if (!pick) {
		return null;
	}
	const kind = slotKind(slot);
	const regions = catalogItem(catalog, pick.defindex)?.r;
	return (
		<>
			<ItemLookFields
				anyEffect
				item={{ defindex: pick.defindex, kind }}
				key={`${slot}-${pick.defindex}`}
				mode="owned"
				onChange={(look) => onChange(withLook(pick, look))}
				value={lookOf(pick)}
			/>
			{onlyOnTitan(kind, lookOf(pick), regions) ? (
				<p className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
					<Badge variant="secondary">Titan servers only</Badge>
					TF2 itself has no such Unusual.
				</p>
			) : null}
			{isWeaponSlot(slot) ? (
				<KillstreakFields onChange={onChange} pick={pick} slot={slot} />
			) : null}
			<SpellFields cls={cls} onChange={onChange} pick={pick} slot={slot} />
			{isCosmeticSlot(slot) ? (
				<PaintRow
					onPaint={(paint) => onChange({ ...pick, paint })}
					paint={pick.paint}
					team={team}
				/>
			) : null}
		</>
	);
}

/** Says which picks the merc in 3D doesn't show, and that they are kept. */
function NotDrawn({
	catalog,
	kit,
}: {
	catalog: ClassCatalog | null;
	kit: Kit;
}) {
	const missing = catalog ? notDrawn(catalog, kit) : [];
	return missing.length > 0 ? (
		<p className="text-pretty text-center text-muted-foreground text-sm">
			Not in 3D yet: {missing.join(", ")}. Your save and link still keep{" "}
			{missing.length === 1 ? "it" : "them"}.
		</p>
	) : null;
}

function CatalogFailed({ slot }: { slot: SlotId }) {
	return (
		<div className="flex min-h-48 items-center justify-center rounded-2xl bg-muted/50 p-6 text-muted-foreground text-sm">
			The TF2 {slot === "taunt" ? "taunt" : "item"} list didn't load. Reload the
			page to try again.
		</div>
	);
}
