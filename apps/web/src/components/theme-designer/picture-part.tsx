"use client";

import type { MediaUpload } from "@hype/contracts/media-uploads";
import {
	THEME_PICTURE_MIN_WIDTH,
	type ThemeCrop,
} from "@hype/contracts/theme-look";
import { useRef, useState } from "react";

import { PictureUploadButton } from "@/components/core/picture-upload-button";
import { usePictureUpload } from "@/hooks/use-picture-upload";

import { PictureCrop, type PictureScene } from "./picture-crop";
import { rememberPicture } from "./scene-colors";
import type { Designer } from "./use-designer";

const CENTER: ThemeCrop = { x: 50, y: 50, zoom: 1 };
const SIZE_NOTE = `At least ${THEME_PICTURE_MIN_WIDTH} pixels wide, and not animated.`;

/** Why a picture cannot be a scene, or null. */
export function pictureTrouble({
	animated,
	width,
}: Pick<MediaUpload, "animated" | "width">): string | null {
	if (animated) {
		return "This picture is animated. Pick a still one.";
	}
	return width < THEME_PICTURE_MIN_WIDTH
		? `This picture is ${width} pixels wide. It needs at least ${THEME_PICTURE_MIN_WIDTH}.`
		: null;
}

/** The member's own picture: adding one, and the part of it that shows. */
export function PicturePart({
	designer,
	picture,
}: {
	designer: Designer;
	/** The picture on the scene now. */
	picture: PictureScene | null;
}) {
	/** The file on its way, and the design it was picked for. */
	const sent = useRef<{
		file: File;
		put: ReturnType<Designer["hold"]>;
	} | null>(null);
	const [refused, setRefused] = useState<string | null>(null);
	const upload = usePictureUpload(async (media) => {
		const from = sent.current;
		const trouble = pictureTrouble(media);
		setRefused(trouble);
		if (!from || trouble) {
			return;
		}
		await rememberPicture(media.url, from.file);
		from.put((look) => ({
			...look,
			scene: {
				desktop: CENTER,
				kind: "picture",
				phone: CENTER,
				upload: media.id,
				url: media.url,
			},
		}));
	});
	const problem = refused ?? upload.error;
	return (
		<div className="space-y-4">
			<div className="space-y-2">
				<PictureUploadButton
					className="h-11 w-full lg:h-10"
					disabled={!upload.enabled}
					label={picture ? "Change the picture" : "Add a picture"}
					onFile={(file) => {
						if (file) {
							setRefused(null);
							sent.current = { file, put: designer.hold() };
							upload.send(file);
						}
					}}
					pending={upload.pending}
				/>
				<p
					className={
						problem
							? "text-destructive text-sm"
							: "text-muted-foreground text-xs"
					}
					role={problem ? "alert" : undefined}
				>
					{problem ?? SIZE_NOTE}
				</p>
			</div>
			{picture ? (
				<PictureCrop
					onChange={(scene) => designer.setLook((look) => ({ ...look, scene }))}
					scene={picture}
				/>
			) : null}
		</div>
	);
}
