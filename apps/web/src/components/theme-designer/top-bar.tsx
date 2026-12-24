"use client";

import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon, ShuffleIcon } from "lucide-react";
import Link from "next/link";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { LOADOUT_PAGES } from "@/config/loadout-pages";

import { sameLook } from "./design-model";
import { DesignsMenu } from "./designs-menu";
import { UndoButtons } from "./undo-buttons";
import type { Designer, Working } from "./use-designer";
import { WearMenu } from "./wear-menu";

const HEIGHT = "h-11 lg:h-10";

/** Saving and wearing, or what is needed for it. */
function SaveButtons({
	designer,
	wide,
	working,
}: {
	designer: Designer;
	wide: boolean;
	working: Working;
}) {
	const { busy, me, plus, save, worn, wornSite } = designer;
	if (!me) {
		return (
			<SteamSignInButton
				className={HEIGHT}
				label={wide ? undefined : "Sign in"}
			/>
		);
	}
	if (!plus) {
		return (
			<Button
				className={HEIGHT}
				nativeButton={false}
				render={<Link href="/plus" />}
				variant="plus"
			>
				Get Titan+
			</Button>
		);
	}
	const isWorn =
		working.id !== null && (working.id === worn || working.id === wornSite);
	const same = working.saved !== null && sameLook(working.look, working.saved);
	return (
		<>
			<Button
				busy={busy === "save"}
				className={HEIGHT}
				disabled={busy !== null || same}
				onClick={save}
				variant={isWorn ? "default" : "secondary"}
			>
				Save
			</Button>
			<WearMenu className={HEIGHT} designer={designer} working={working} />
		</>
	);
}

/** Back, the design's name with its list, and what to do with it. */
export function TopBar({
	designer,
	surprise,
	surprising,
	wide,
	working,
}: {
	designer: Designer;
	surprise: () => void;
	surprising: boolean;
	wide: boolean;
	working: Working;
}) {
	return (
		<div className="flex min-w-0 shrink-0 items-center gap-1 lg:gap-2">
			<Button
				aria-label="Back to Website look"
				className="size-11 shrink-0 lg:size-10"
				nativeButton={false}
				render={<Link href={LOADOUT_PAGES.site.path} />}
				size="icon"
				variant="ghost"
			>
				<ArrowLeftIcon aria-hidden="true" />
			</Button>
			<DesignsMenu designer={designer} working={working} />
			<div className="ml-auto flex shrink-0 items-center gap-2">
				{wide ? <UndoButtons designer={designer} /> : null}
				{wide ? (
					<Button
						busy={surprising}
						className={HEIGHT}
						disabled={designer.busy !== null}
						onClick={surprise}
						variant="outline"
					>
						<ShuffleIcon aria-hidden="true" />
						Surprise me
					</Button>
				) : null}
				<SaveButtons designer={designer} wide={wide} working={working} />
			</div>
		</div>
	);
}
