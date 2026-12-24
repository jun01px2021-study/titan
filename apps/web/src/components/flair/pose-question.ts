// A pose shows on the Titan 3D avatar, and a Steam picture has no figure
// (#1969): a player who puts one on is asked once whether to use the 3D avatar.
// Loaded when it is asked (wardrobe/use-wear-wardrobe.ts).

import type { AvatarChoice } from "@hype/contracts/avatar-choice";
import type { WardrobeResponse } from "@hype/contracts/wardrobe";
import type { QueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { uploadErrorText } from "@/lib/media-upload";
import { toast } from "@/lib/toast";
import {
	AVATAR_CHOICE_KEY,
	drawOwnAvatar,
	saveAvatar,
	showSavedAvatar,
} from "./titan-avatar";

const ASKED_KEY = "titan-avatar-asked";
const QUESTION_ID = "titan-avatar-question";
const DRAWING_ID = "titan-avatar-drawing";
/** Long enough to read it and look at the pose. */
const ASK_MS = 20_000;

/** True the first time; a browser that keeps nothing asks each time. */
function firstTime(): boolean {
	try {
		const asked = window.localStorage.getItem(ASKED_KEY) !== null;
		window.localStorage.setItem(ASKED_KEY, "1");
		return !asked;
	} catch {
		return true;
	}
}

async function switchTo3d(
	queryClient: QueryClient,
	steamId: string,
	done: () => void
): Promise<void> {
	toast.loading("Drawing your 3D avatar", { id: DRAWING_ID });
	try {
		const { equipped } = await api.get<WardrobeResponse>("/api/wardrobe");
		const avatar = await drawOwnAvatar(queryClient, {
			steamId,
			tfClass: null,
			wardrobe: equipped,
		});
		showSavedAvatar(queryClient, await saveAvatar(avatar));
		toast.success("Your 3D avatar shows everywhere on titan.tf now.", {
			id: DRAWING_ID,
		});
		done();
	} catch (error) {
		toast.error(uploadErrorText(error), { id: DRAWING_ID });
	}
}

/** Asks, unless the avatar is 3D already or the player was asked before. */
export async function askFor3dAvatar(
	queryClient: QueryClient,
	steamId: string,
	done: () => void
): Promise<void> {
	const choice = await queryClient.fetchQuery({
		queryFn: () => api.get<AvatarChoice>("/api/core/avatar"),
		queryKey: AVATAR_CHOICE_KEY,
	});
	if (choice.kind === "loadout" || !firstTime()) {
		return;
	}
	toast("Use your 3D avatar to show it?", {
		action: {
			label: "Use it",
			onClick: () => {
				switchTo3d(queryClient, steamId, done);
			},
		},
		description: "A Steam picture cannot show a pose.",
		duration: ASK_MS,
		id: QUESTION_ID,
	});
}
