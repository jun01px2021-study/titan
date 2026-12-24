"use client";

import {
	THEME_PICTURE_MIN_WIDTH,
	type ThemeCrop,
} from "@hype/contracts/theme-look";

import { OwnPicture } from "./own-picture";
import { PictureCrop, type PictureScene } from "./picture-crop";
import { rememberPicture } from "./scene-colors";
import type { Designer } from "./use-designer";

const CENTER: ThemeCrop = { x: 50, y: 50, zoom: 1 };

/** The member's own picture: adding one, and the part of it that shows. */
export function PicturePart({
	designer,
	picture,
}: {
	designer: Designer;
	/** The picture on the scene now. */
	picture: PictureScene | null;
}) {
	return (
		<div className="space-y-4">
			<OwnPicture
				has={picture !== null}
				minWidth={THEME_PICTURE_MIN_WIDTH}
				onPick={() => {
					// The design it was picked for, whichever is open once it is up.
					const put = designer.hold();
					return async (media, file) => {
						await rememberPicture(media.url, file);
						put((look) => ({
							...look,
							scene: {
								desktop: CENTER,
								kind: "picture",
								phone: CENTER,
								upload: media.id,
								url: media.url,
							},
						}));
					};
				}}
			/>
			{picture ? (
				<PictureCrop
					onChange={(scene) => designer.setLook((look) => ({ ...look, scene }))}
					scene={picture}
				/>
			) : null}
		</div>
	);
}
