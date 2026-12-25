// Handing over the link of a loadout: one press copies it and, on a phone or
// tablet, opens the share menu too. No React here.

import { toast } from "@/lib/toast";

/** Whether the press left the browser willing to copy. */
async function copied(url: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(url);
		return true;
	} catch {
		return false;
	}
}

/** The share menu of a touch device. Closing it without a choice is fine. */
async function shared(title: string, url: string): Promise<boolean> {
	if (
		typeof navigator.share !== "function" ||
		!window.matchMedia("(pointer: coarse)").matches
	) {
		return false;
	}
	try {
		await navigator.share({ title, url });
		return true;
	} catch (error) {
		return error instanceof DOMException && error.name === "AbortError";
	}
}

/** Copies the link and opens the share menu. A browser that allows neither so
 * long after the press gets a button to press again. */
export async function giveLink({
	path,
	title,
}: {
	path: string;
	title: string;
}): Promise<void> {
	const url = new URL(path, window.location.origin).href;
	const [copy, menu] = await Promise.all([copied(url), shared(title, url)]);
	if (copy) {
		toast.success("Link copied", { description: title });
	} else if (!menu) {
		toast.info("The link is ready", {
			action: {
				label: "Copy link",
				onClick: async () => {
					if (await copied(url)) {
						toast.success("Link copied", { description: title });
					} else {
						toast.error("Your browser didn't let the page copy", {
							description: url,
						});
					}
				},
			},
			description: title,
		});
	}
}
