"use client";

// The builder's loadout, kept in the address: every change rewrites the
// query string in place (no new history entry, no reload), so the address
// is always the share link of what is on screen.

import type { ClassCatalog, TeamId, TfClass } from "@hype/tf-stage";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import {
	isWeaponSlot,
	type KitItem,
	type SlotId,
	starterKit,
	type WeaponSlot,
	withItem,
} from "./loadout-kit";
import {
	DEFAULT_CLASS,
	type LoadoutLink,
	MAX_LOADOUT_NAME,
	placeEffect,
	readLoadout,
	writeLoadout,
} from "./loadout-link";
import { withoutRandom } from "./random-slots";

function fresh(cls: TfClass): LoadoutLink {
	return { cls, effect: "", held: "primary", kit: null, name: "" };
}

/** What a new class or a fresh start keeps of the loadout before it: its
 * name, and the team it is shown in. */
function kept(now: LoadoutLink): Pick<LoadoutLink, "name" | "team"> {
	return now.team ? { name: now.name, team: now.team } : { name: now.name };
}

export interface Tf2LoadoutState {
	loadout: LoadoutLink;
	/** Puts a whole loadout on the merc: a saved one, opened by its slug.
	 * A loadout that names no team keeps the one shown. */
	open: (loadout: LoadoutLink) => void;
	/** Back to what the class walks in with; the name and team stay. */
	reset: () => void;
	setClass: (cls: TfClass) => void;
	setHeld: (slot: WeaponSlot) => void;
	setName: (name: string) => void;
	/** Puts a pick in a slot, or empties it; the slot is no longer random. The
	 * catalog fills in the rest of the kit the first time a class changes what
	 * it walked in with. */
	setSlot: (
		catalog: ClassCatalog,
		slot: SlotId,
		pick: KitItem | undefined
	) => void;
	/** Shows the merc in RED or BLU: his skin, and his team paints' side. */
	setTeam: (team: TeamId) => void;
}

export function useTf2Loadout(): Tf2LoadoutState {
	const params = useSearchParams();
	const [loadout, setLoadout] = useState<LoadoutLink>(
		() => readLoadout(params.toString()) ?? fresh(DEFAULT_CLASS)
	);

	useEffect(() => {
		const { pathname } = window.location;
		const write = () => {
			const query = writeLoadout(loadout, window.location.search);
			if (`?${query}` !== window.location.search) {
				window.history.replaceState(null, "", `?${query}`);
			}
		};
		write();
		// Back closes the sheet of loadouts, onto the address from before it
		// opened: what was put on since goes in there too.
		const onBack = () => {
			if (window.location.pathname === pathname) {
				write();
			}
		};
		window.addEventListener("popstate", onBack);
		return () => window.removeEventListener("popstate", onBack);
	}, [loadout]);

	const setClass = useCallback((cls: TfClass) => {
		setLoadout((now) =>
			now.cls === cls ? now : { ...fresh(cls), ...kept(now) }
		);
	}, []);

	const setSlot = useCallback(
		(catalog: ClassCatalog, slot: SlotId, pick: KitItem | undefined) => {
			setLoadout((now) => {
				const kit = withItem(
					now.kit ?? starterKit(catalog, now.cls),
					slot,
					pick
				);
				const held = isWeaponSlot(slot) && pick ? slot : now.held;
				return {
					...now,
					held,
					random: withoutRandom(now.random ?? {}, slot),
					...placeEffect(kit, now.effect),
				};
			});
		},
		[]
	);

	const setHeld = useCallback((held: WeaponSlot) => {
		setLoadout((now) => ({ ...now, held }));
	}, []);

	const setName = useCallback((name: string) => {
		setLoadout((now) => ({ ...now, name: name.slice(0, MAX_LOADOUT_NAME) }));
	}, []);

	const setTeam = useCallback((team: TeamId) => {
		setLoadout(({ team: _shown, ...now }) =>
			team === "red" ? now : { ...now, team }
		);
	}, []);

	const open = useCallback((next: LoadoutLink) => {
		setLoadout((now) =>
			next.team || !now.team ? next : { ...next, team: now.team }
		);
	}, []);

	const reset = useCallback(() => {
		setLoadout((now) => ({ ...fresh(now.cls), ...kept(now) }));
	}, []);

	return {
		loadout,
		open,
		reset,
		setClass,
		setHeld,
		setName,
		setSlot,
		setTeam,
	};
}
