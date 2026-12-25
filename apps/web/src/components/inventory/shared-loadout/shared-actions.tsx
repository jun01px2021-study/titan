"use client";

// What anybody can do with a shared loadout (#2031): wear it on the preset
// they use in game and save a copy of their own. Signed out, Wear and
// Save lead to Steam sign-in and back to this very page.

import { WEAPON_CLASSES } from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { CopyPlusIcon } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { QueryError } from "@/components/site/query-state";
import { SteamIcon } from "@/components/site/steam-sign-in-button";
import { loadoutErrorText } from "@/components/tf2/loadouts/loadout-errors";
import {
	type LoadoutPayload,
	payloadProblem,
} from "@/components/tf2/loadouts/loadout-payload";
import { useRefreshLoadouts } from "@/components/tf2/loadouts/loadout-queries";
import { usePresetLoadouts } from "@/components/tf2/loadouts/use-preset-loadouts";
import { useMe } from "@/hooks/use-me";
import { steamSignInUrl } from "@/lib/steam-sign-in";
import { toast } from "@/lib/toast";

import { useWear } from "../saved-loadouts/use-wear";
import { isWorn, WearButton } from "../saved-loadouts/wear-button";
import {
	type WornRow,
	wearChange,
	wornOn,
} from "../saved-loadouts/wear-change";
import { useLoadout } from "../use-loadout";
import { useWeaponLoadout } from "../use-weapon-loadout";

interface WearProps {
	/** In place of "Wear". */
	label?: string;
	/** The viewer's own loadout: worn itself, not a copy of it. */
	mine?: boolean;
	name: string;
	/** One loadout, or one per class. Empty while the items load. */
	rows: readonly WornRow[];
	variant?: "default" | "secondary";
}

function WearOn({
	label,
	mine = false,
	name,
	preset,
	rows,
	variant,
}: WearProps & { preset: number }) {
	const weapons = useWeaponLoadout();
	const worn = usePresetLoadouts(preset);
	const wear = useWear(preset);
	const failed = [weapons, worn].find(({ isError }) => isError);
	if (failed) {
		return (
			<QueryError
				error={failed.error}
				onRetry={() => failed.refetch()}
				title="What you wear didn't load"
			/>
		);
	}
	const { data: kept } = weapons;
	const { data: now } = worn;
	const ready = kept !== undefined && now !== undefined && rows.length > 0;
	return (
		<WearButton
			disabled={!ready}
			label={label}
			name={name}
			on={
				ready &&
				rows.every((row) => isWorn(wornOn(now, row.payload.class), row, mine))
			}
			onWear={() => {
				if (kept) {
					wear(
						rows.flatMap((row) => {
							const cls = WEAPON_CLASSES.find(
								({ id }) => id === row.payload.class
							);
							return cls ? wearChange({ cls, kept, mine, preset, row }) : [];
						})
					);
				}
			}}
			variant={variant}
		/>
	);
}

/** On the preset in use, because that is the one the player walks in with. */
function WearNow(props: WearProps) {
	const { data, error, isError, refetch } = useLoadout();
	if (isError) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title="Your presets didn't load"
			/>
		);
	}
	return data ? (
		<WearOn {...props} preset={data.activePreset} />
	) : (
		<WearButton
			disabled
			label={props.label}
			name={props.name}
			on={false}
			onWear={() => undefined}
			variant={props.variant}
		/>
	);
}

export function WearShared({
	backTo,
	...props
}: WearProps & {
	/** This page, for the way back from Steam sign-in. */
	backTo: string;
}) {
	const { data: me } = useMe();
	if (me) {
		return <WearNow variant="default" {...props} />;
	}
	return (
		<Button
			nativeButton={false}
			render={<a href={steamSignInUrl(backTo)} />}
			variant={props.variant ?? "default"}
		>
			<SteamIcon className="size-4" />
			Sign in to wear
		</Button>
	);
}

/** Puts a copy in My loadouts, seen by nobody else. */
export function SaveCopy({
	backTo,
	label = "Save a copy",
	onSave,
	payload,
}: {
	backTo: string;
	label?: string;
	onSave: (payload: LoadoutPayload) => Promise<unknown>;
	/** Null while the items load. */
	payload: LoadoutPayload | null;
}) {
	const { data: me } = useMe();
	const router = useRouter();
	const refresh = useRefreshLoadouts();
	const save = useMutation({
		mutationFn: onSave,
		onError: (error) => toast.error(loadoutErrorText(error)),
		onSuccess: () => {
			toast.success("Saved to My loadouts", {
				action: {
					label: "Open",
					onClick: () => router.push("/loadout?loadouts=mine" as Route),
				},
			});
			// Not awaited: the button says it is saved by now.
			refresh();
		},
	});
	if (!me) {
		return (
			<Button
				nativeButton={false}
				render={<a href={steamSignInUrl(backTo)} />}
				variant="secondary"
			>
				<CopyPlusIcon aria-hidden />
				Sign in to save a copy
			</Button>
		);
	}
	const face = save.isSuccess ? "Copy saved" : label;
	return (
		<Button
			busy={save.isPending}
			disabled={!payload || save.isSuccess}
			onClick={() => {
				const problem = payload && payloadProblem(payload);
				if (problem) {
					toast.error(problem);
				} else if (payload) {
					save.mutate(payload);
				}
			}}
			variant="secondary"
		>
			<CopyPlusIcon aria-hidden />
			{face}
		</Button>
	);
}
