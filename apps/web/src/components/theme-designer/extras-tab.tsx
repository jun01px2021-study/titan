"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { FLAIR_KIND_LABEL, findFlairItem } from "@hype/contracts/flair-catalog";
import { type ThemeCover, themeOfPiece } from "@hype/contracts/flair-themes";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { ChevronRightIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FlairPicture } from "@/components/flair/flair-preview";
import { ThemeThumb } from "@/components/flair/theme-scene";

import { withPiece } from "./design-model";
import { EXTRA_KINDS } from "./look-parts";
import type { PreviewPlayer } from "./preview-profile";
import type { Designer, Working } from "./use-designer";

/* The picker is a chunk of its own, like in the Loadout. */
const LookPicker = dynamic(
	() => import("@/components/flair/look-picker").then((m) => m.LookPicker),
	{ ssr: false }
);

const NO_ITEMS: ReadonlySet<string> = new Set();
const NOTHING = {};
const nothing = () => undefined;

const isExtra = (kind: string): kind is ThemeCover =>
	EXTRA_KINDS.some((extra) => extra === kind);

/** The picture and the name of the piece in a row. */
function pieceOf(look: ThemeLook, kind: ThemeCover, owner: string) {
	const id = look.pieces[kind];
	const item = id === undefined ? undefined : findFlairItem(id);
	const theme = id === undefined || item ? undefined : themeOfPiece(id, kind);
	return {
		name: plainText((item ?? theme)?.name) || "None",
		picture: theme ? (
			<ThemeThumb className="h-9 w-full rounded-md" id={theme.id} />
		) : (
			<FlairPicture item={item} kind={kind} owner={owner} />
		),
	};
}

/** The items on the profile, picked with the Loadout's own picker. */
export function ExtrasTab({
	designer,
	player,
	working,
}: {
	designer: Designer;
	player: PreviewPlayer;
	working: Working;
}) {
	const [kind, setKind] = useState<ThemeCover | null>(null);
	const opened = useOpenedOnce(kind !== null);
	const { look } = working;
	return (
		<div className="space-y-1">
			{EXTRA_KINDS.map((extra) => {
				const { name, picture } = pieceOf(look, extra, player.steamId);
				return (
					<button
						className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
						key={extra}
						onClick={() => setKind(extra)}
						type="button"
					>
						<span
							aria-hidden="true"
							className="flex w-14 shrink-0 items-center justify-center overflow-hidden"
						>
							{picture}
						</span>
						<span className="min-w-0 flex-1">
							<span className="block text-sm">{FLAIR_KIND_LABEL[extra]}</span>
							<span className="block truncate text-muted-foreground text-xs">
								{name}
							</span>
						</span>
						<ChevronRightIcon
							aria-hidden="true"
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</button>
				);
			})}
			{opened ? (
				<LookPicker
					equipped={look.pieces}
					onClose={() => setKind(null)}
					onEquip={(picked, id) => {
						if (isExtra(picked)) {
							designer.setLook((old) => withPiece(old, picked, id));
						}
					}}
					onWardrobe={nothing}
					owned={designer.owned}
					pending={false}
					self={player}
					slot={kind && { kind, source: "flair" }}
					wardrobeEquipped={NOTHING}
					wardrobeOwned={NO_ITEMS}
				/>
			) : null}
		</div>
	);
}
