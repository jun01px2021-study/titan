"use client";

// What anybody can do with a shared loadout (#2031): wear it on the preset
// they use in game and save a copy of their own. Signed out, Wear and
// Save lead to Steam sign-in and back to this very page.

import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { CopyPlusIcon } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { lazy, Suspense } from "react";

import { SteamIcon } from "@/components/site/steam-sign-in-button";
import { loadoutErrorText } from "@/components/tf2/loadouts/loadout-errors";
import {
	type LoadoutPayload,
	payloadProblem,
} from "@/components/tf2/loadouts/loadout-payload";
import { useRefreshLoadouts } from "@/components/tf2/loadouts/loadout-queries";
import { useMe } from "@/hooks/use-me";
import { steamSignInUrl } from "@/lib/steam-sign-in";
import { toast } from "@/lib/toast";

import { WearButton } from "../saved-loadouts/wear-button";
import type { WearProps } from "./wear-now";

/* Signed in only: what the viewer wears, and the saving of it. */
const WearNow = lazy(() =>
	import("./wear-now").then((m) => ({ default: m.WearNow }))
);

export function WearShared({
	backTo,
	...props
}: WearProps & {
	/** This page, for the way back from Steam sign-in. */
	backTo: string;
}) {
	const { data: me } = useMe();
	if (me) {
		const { label, name, variant = "default" } = props;
		return (
			<Suspense
				fallback={
					<WearButton
						disabled
						label={label}
						name={name}
						on={false}
						onWear={() => undefined}
						variant={variant}
					/>
				}
			>
				<WearNow {...props} variant={variant} />
			</Suspense>
		);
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
