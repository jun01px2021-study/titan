"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Keeps `?photo=<id>` in the address in step with the open picture. */
export function writePhotoParam(id: string | null) {
	const url = new URL(window.location.href);
	if (url.searchParams.get("photo") === id) {
		return;
	}
	if (id) {
		url.searchParams.set("photo", id);
	} else {
		url.searchParams.delete("photo");
	}
	window.history.replaceState(null, "", url);
}

/**
 * The open picture of a gallery that shows all it has at once, in step with
 * `?photo=<id>`: a link to a picture opens it, a copied address names it.
 * The result goes to `Lightbox`. Needs a <Suspense> around it.
 */
export function useOpenPhoto(images: readonly { id: string }[]) {
	const linked = useSearchParams().get("photo");
	const [openId, setOpenId] = useState(linked);
	const [viewing, setViewing] = useState(linked !== null);
	const has = (id: string | null) => images.some((image) => image.id === id);
	const open = viewing && has(openId);
	useEffect(() => {
		writePhotoParam(open ? openId : null);
	}, [open, openId]);
	return {
		// The viewer counts its first picture as chosen already: opening that
		// one reports no other change.
		onOpenChange: (next: boolean) => {
			setViewing(next);
			if (next) {
				setOpenId((id) => (has(id) ? id : (images[0]?.id ?? null)));
			}
		},
		onOpenIdChange: setOpenId,
		open,
		openId,
	};
}
