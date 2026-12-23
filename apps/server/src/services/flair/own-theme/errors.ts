import {
	THEME_DESIGN_ERROR_CODES as CODES,
	THEME_DESIGN_MAX,
} from "@hype/contracts/theme-designs";
import { THEME_PICTURE_MIN_WIDTH } from "@hype/contracts/theme-look";

import { FlairError } from "../errors";

export const plusRequired = () =>
	new FlairError(
		403,
		CODES.plusRequired,
		"Only Titan+ members can design their own theme. Your designs are kept."
	);

export const designNotFound = () =>
	new FlairError(404, CODES.notFound, "That design was not found");

export const designLimit = () =>
	new FlairError(
		409,
		CODES.limit,
		`You can keep ${THEME_DESIGN_MAX} designs. Delete one to make room.`
	);

export const designUnsaved = () =>
	new FlairError(409, CODES.unsaved, "Save this design first");

export const pictureNotFound = () =>
	new FlairError(
		404,
		CODES.pictureNotFound,
		"That picture was not found. Pick a still picture you uploaded."
	);

export const pictureTooSmall = () =>
	new FlairError(
		400,
		CODES.pictureTooSmall,
		`The picture must be at least ${THEME_PICTURE_MIN_WIDTH} pixels wide`
	);
