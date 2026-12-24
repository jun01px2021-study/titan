import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { designHash, hasOwnPicture, type SharedDesign } from "./share-link";

/** Copies a link that opens this design in anyone's theme designer. */
export async function shareDesign({ look, name }: SharedDesign): Promise<void> {
	try {
		const url = new URL("/theme", window.location.origin);
		url.hash = await designHash({ look, name });
		await navigator.clipboard.writeText(url.toString());
		toast.success("Link copied. Whoever opens it gets a copy to change.", {
			description: hasOwnPicture(look)
				? "Your own picture is not in it."
				: undefined,
		});
	} catch (error) {
		toast.error(errorMessage(error));
	}
}
