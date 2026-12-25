// What the owner of a sponsored server reads about a map they uploaded
// (titantf/titan#672). Pure, unit-tested.
import type {
	SponsoredMap,
	SponsoredMapRollout,
	SponsoredMapShownState,
} from "@hype/contracts/sponsored-map-uploads";

import type { Tone } from "@/components/admin/kit/status-pill";

import { unsentFiles } from "../admin/map-adds/upload-plan";

export interface MapStateText {
	label: string;
	text: string;
	tone: Tone;
}

const ROLLOUT: Record<SponsoredMapRollout, MapStateText> = {
	adding: {
		label: "Approved",
		text: "It is on its way to your server.",
		tone: "accent",
	},
	done: {
		label: "On your server",
		text: "Staff decide whether it joins the map rotation.",
		tone: "good",
	},
	later: {
		label: "Approved",
		text: "Your server gets it the first time the map is played.",
		tone: "good",
	},
	stopped: {
		label: "Stopped",
		text: "Staff stopped adding it. Open a support ticket to ask why.",
		tone: "neutral",
	},
	stuck: {
		label: "Approved",
		text: "It did not get to your server yet. Staff see what is wrong.",
		tone: "wait",
	},
};

const STATE: Record<
	Exclude<SponsoredMapShownState, "approved" | "uploading">,
	MapStateText
> = {
	checking: {
		label: "Checking the files",
		text: "After that it goes to staff. This takes a few minutes.",
		tone: "accent",
	},
	expired: {
		label: "Expired",
		text: "It waited too long, so its files are deleted. Upload it again.",
		tone: "neutral",
	},
	refused: { label: "Refused", text: "", tone: "bad" },
	waiting: {
		label: "Waiting for staff",
		text: "You get a notification when they have decided.",
		tone: "wait",
	},
};

/** An upload that is not complete, and does not run on this page. */
function stoppedText({ files, upload, uploadedBy }: SponsoredMap): string {
	if (!upload?.mine) {
		return `Only ${uploadedBy} can send the rest.`;
	}
	const unsent = unsentFiles(files, upload);
	return unsent.length > 0
		? `The upload was stopped, or runs in another tab. To go on, choose ${unsent.map(({ name }) => name).join(" and ")} again: only the missing part is sent.`
		: "All files are here, but they were not sent to staff yet.";
}

/** The state of one map in words; `sending`: this page sends its files. */
export function sponsoredMapState(
	item: SponsoredMap,
	sending = false
): MapStateText {
	if (item.state === "uploading") {
		return sending
			? { label: "Uploading", text: "", tone: "accent" }
			: { label: "Not complete", text: stoppedText(item), tone: "wait" };
	}
	if (item.state === "approved") {
		return ROLLOUT[item.rollout ?? "adding"];
	}
	const state = STATE[item.state];
	return item.reason ? { ...state, text: item.reason } : state;
}
