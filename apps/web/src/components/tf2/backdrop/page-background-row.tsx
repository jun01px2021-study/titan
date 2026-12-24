"use client";

// Loadout, Website part: the page background made in Easy SFM. Shows
// it small, sets how dim it sits, takes it away, or sends the player to
// Easy SFM to make one.

import { Button } from "@hype/ui/components/button";
import { ClapperboardIcon, CloudUploadIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { SettingRow } from "@/components/core/setting-controls";
import { Choice } from "@/components/tf2/choice";
import { useMe } from "@/hooks/use-me";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import {
	clearPageBackground,
	DIMS,
	savePictureToAccount,
	setPageBackgroundDim,
	usePageBackground,
} from "./page-background-store";

/** How dim the picture sits: three filled words in a row. */
export function DimPicker({ disabled }: { disabled?: boolean }) {
	const { dim } = usePageBackground();
	return (
		<fieldset aria-label="How dim" className="flex gap-1">
			{DIMS.map((entry) => (
				<Choice
					className="h-8 px-2.5 font-medium text-sm"
					disabled={disabled}
					key={entry.id}
					on={entry.id === dim}
					onClick={() => setPageBackgroundDim(entry.id)}
				>
					{entry.name}
				</Choice>
			))}
		</fieldset>
	);
}

/** Where the picture is kept, for the row's description. */
function whereKept(userId: string | null, onAccount: boolean): string {
	if (onAccount) {
		return "Saved to your account.";
	}
	return userId ? "Only on this device so far." : "Saved on this device.";
}

export function PageBackgroundRow() {
	const { account, sending, url } = usePageBackground();
	const { data: me } = useMe();
	const userId = me?.user.id ?? null;
	const onAccount = userId !== null && account === userId;
	const [clearing, setClearing] = useState(false);

	async function save() {
		if (userId && !(await savePictureToAccount(userId))) {
			toast.error("The picture was not saved to your account. Try again.");
		}
	}

	async function clear() {
		setClearing(true);
		try {
			await clearPageBackground(userId);
		} catch (error) {
			toast.error(errorMessage(error));
		} finally {
			setClearing(false);
		}
	}

	if (!url) {
		return (
			<SettingRow
				description="Film a scene in Studio and set it behind every page."
				id="setting-page-background"
				label="Page background"
			>
				<Button
					nativeButton={false}
					render={<Link href="/studio/film" />}
					variant="secondary"
				>
					<ClapperboardIcon aria-hidden />
					Make one
				</Button>
			</SettingRow>
		);
	}
	return (
		<SettingRow
			description={`Your Studio scene behind every page. Hidden with the quiet look. ${whereKept(userId, onAccount)}`}
			id="setting-page-background"
			label="Page background"
		>
			<div className="flex flex-wrap items-center gap-2">
				{/* biome-ignore lint/performance/noImgElement: a blob URL from this browser. */}
				<img
					alt="Your page background"
					className="aspect-video h-8 rounded-md object-cover"
					height={32}
					src={url}
					width={57}
				/>
				<DimPicker />
				{userId && !onAccount ? (
					<Button busy={sending} onClick={save} size="sm" variant="ghost">
						<CloudUploadIcon aria-hidden />
						Save to account
					</Button>
				) : null}
				<Button
					nativeButton={false}
					render={<Link href="/studio/film" />}
					size="sm"
					variant="ghost"
				>
					<ClapperboardIcon aria-hidden />
					New
				</Button>
				<Button
					aria-label="Remove page background"
					busy={clearing}
					onClick={clear}
					size="icon"
					variant="ghost"
				>
					<Trash2Icon aria-hidden />
				</Button>
			</div>
		</SettingRow>
	);
}
