import { toast } from "@/lib/toast";

import { designHash, hasOwnPicture, type SharedDesign } from "./share-link";

async function designLink(design: SharedDesign): Promise<string> {
	const url = new URL("/theme", window.location.origin);
	url.hash = await designHash(design);
	return url.toString();
}

/**
 * Hands the link over while it is still being made: Safari only lets a page
 * copy inside the press itself, not after waiting for something.
 */
async function copyLink(link: Promise<string>): Promise<void> {
	if (typeof ClipboardItem === "undefined") {
		await navigator.clipboard.writeText(await link);
		return;
	}
	const text = link.then((url) => new Blob([url], { type: "text/plain" }));
	await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
}

/** Copies a link that opens this design in anyone's theme designer. */
export async function shareDesign({ look, name }: SharedDesign): Promise<void> {
	try {
		await copyLink(designLink({ look, name }));
		toast.success("Link copied. Whoever opens it gets a copy to change.", {
			description: hasOwnPicture(look)
				? "Your own picture is not in it."
				: undefined,
		});
	} catch {
		toast.error("Your browser did not let us copy the link", {
			description: "Allow copying for this site, then try again.",
		});
	}
}
