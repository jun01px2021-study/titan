import type { FlairPiece } from "@hype/contracts/flair-piece";
import { PIECE_PICTURE_MIN_WIDTH } from "@hype/contracts/flair-piece";
import {
	LOOK_PIECE_ERROR_CODES as CODES,
	LOOK_PIECE_MAX,
} from "@hype/contracts/look-pieces";

import { FlairError } from "../errors";

export const plusRequired = () =>
	new FlairError(
		403,
		CODES.plusRequired,
		"Only Titan+ members can wear a design of their own. Your designs are kept."
	);

export const pieceNotFound = () =>
	new FlairError(404, CODES.notFound, "That design was not found");

export const pieceLimit = () =>
	new FlairError(
		409,
		CODES.limit,
		`You can keep ${LOOK_PIECE_MAX} designs. Delete one to make room.`
	);

export const pieceWrongKind = () =>
	new FlairError(
		400,
		CODES.wrongKind,
		"A saved design stays what it is. Save this one as a new design."
	);

export const pieceNotOffered = () =>
	new FlairError(
		400,
		CODES.notOffered,
		"That font or effect is not in the lists. Pick another one."
	);

export const pictureNotFound = () =>
	new FlairError(
		404,
		CODES.pictureNotFound,
		"That picture was not found. Pick a still picture you uploaded."
	);

export const pictureTooSmall = (
	kind: Exclude<FlairPiece["kind"], "nameStyle">
) =>
	new FlairError(
		400,
		CODES.pictureTooSmall,
		`The picture must be at least ${PIECE_PICTURE_MIN_WIDTH[kind]} pixels wide`
	);
