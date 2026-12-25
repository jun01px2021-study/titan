"use client";

// The TF2 builder: pick a class, dress it from every TF2 item or fetch what
// the player has equipped in TF2, give each item its skin, wear, killstreak,
// spells and any unusual effect, paint the cosmetics, pick eight taunts, save
// it to the account, wear it on Titan's servers and share the link. Works
// signed out: the loadout lives in the address, and only saving needs an
// account. The merc stays in view on wide screens while the backpack scrolls
// beside it, in RED or BLU: the team paints leave their own colour on each
// side. He plays a taunt while its slot is open, else the first one.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { LinkIcon, RotateCcwIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { SkeletonOf } from "@/components/site/skullet";
import { LOADOUT_PAGES } from "@/config/loadout-pages";
import { useMe } from "@/hooks/use-me";

import { Backpack } from "./backpack";
import { SAMPLE_CATALOG } from "./backpack-sample";
import { CatalogFailed } from "./catalog-failed";
import { ClassPicker } from "./class-picker";
import { classTitle } from "./classes";
import { FilmIt } from "./film-it";
import {
	hasTaunt,
	isWeaponSlot,
	moveTaunt,
	type SlotId,
	slotAt,
	slotsFor,
	starterKit,
} from "./loadout-kit";
import { MAX_LOADOUT_NAME } from "./loadout-link";
import { LoadoutPoster } from "./loadout-poster";
import { LoadoutSlots } from "./loadout-slots";
import { loadoutHref } from "./loadouts/loadout-payload";
import { OpenedBy, SaveLoadout } from "./loadouts/save-loadout";
import { giveLink } from "./loadouts/share-link";
import { useOpenedLoadout } from "./loadouts/use-opened-loadout";
import { PickDetails } from "./pick-details";
import { LoadoutRandomizer } from "./randomize/loadout-randomizer";
import { rememberLoadout } from "./recent-loadouts";
import { FetchLoadout } from "./steam-loadout/fetch-loadout";
import { useSteamLoadout } from "./steam-loadout/use-steam-loadout";
import { TauntPlace } from "./taunt-place";
import { isTauntSlot } from "./taunt-slots";
import { MissingTaunts } from "./titan-taunt-note";
import { useKitCatalog } from "./use-kit-catalog";
import { useTf2Loadout } from "./use-tf2-loadout";

/* Signed in only, and they bring the item picker: a chunk of their own. */
const KeptWeapons = dynamic(
	() => import("./kept-weapons").then((m) => m.KeptWeapons),
	{ ssr: false }
);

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
	// He plays a taunt of the loadout, once it has one.
	const [taunting, setTaunting] = useState(false);
	const nameField = useRef<HTMLInputElement>(null);
	// Save was pressed with no name: the field says so until one is typed.
	const [nameMissing, setNameMissing] = useState(false);
	// What the class wears now: its own picks, or what it walked in with.
	const kit = loadout.kit ?? (catalog ? starterKit(catalog, loadout.cls) : {});
	// No taunt slots while no list of taunts is out, unless the link has one.
	const hasTaunts = taunts !== "none" || hasTaunt(kit);
	const slots = slotsFor(loadout.cls, kit, hasTaunts);
	const at = slotAt(slots, opening);
	// The taunt slots wait for the list of taunts, the others don't.
	const listState = isTauntSlot(at) && state === "ready" ? taunts : state;

	return (
		<div className="space-y-5">
			<ClassPicker
				at={loadout.cls}
				onPick={(cls) => {
					setTaunting(false);
					steam.pickClass(cls);
				}}
			/>
			<div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
				<LoadoutPoster
					at={at}
					catalog={catalog}
					className="self-start lg:sticky lg:top-6"
					kit={kit}
					loadout={loadout}
					onTaunting={setTaunting}
					onTeam={setTeam}
					taunting={taunting}
				/>
				<div className="min-w-0 space-y-5">
					<FetchLoadout
						backTo={LOADOUT_PAGES.titan.path}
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
							backTo={LOADOUT_PAGES.titan.path}
							catalog={catalog}
							className="flex-1 sm:flex-none"
							kit={kit}
							loadout={loadout}
							open={open}
						/>
						<Button
							className="flex-1 sm:flex-none"
							onClick={() => {
								rememberLoadout(loadout);
								giveLink({
									path: loadoutHref(loadout, opened.detail?.slug),
									title: loadout.name || `${classTitle(loadout.cls)} loadout`,
								});
							}}
							variant="secondary"
						>
							<LinkIcon aria-hidden />
							Copy link
						</Button>
						<FilmIt className="flex-1 sm:flex-none" link={loadout} />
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
							setTaunting(isTauntSlot(slot));
							if (isWeaponSlot(slot)) {
								setHeld(slot);
							}
						}}
						slots={slots}
						team={team}
					/>
					<MissingTaunts kit={kit} />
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
									// The search stays from one taunt slot to the next.
									key={`${loadout.cls}-${isTauntSlot(at) ? "taunt" : at}`}
									onPick={(next) => {
										setTaunting(isTauntSlot(at));
										setSlot(items, at, next);
									}}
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
								{isTauntSlot(at) && kit[at] && !isSample ? (
									<TauntPlace
										kit={kit}
										onMove={(to) => {
											open({ ...loadout, kit: moveTaunt(kit, at, to) });
											setAt(to);
										}}
										slot={at}
									/>
								) : null}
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
