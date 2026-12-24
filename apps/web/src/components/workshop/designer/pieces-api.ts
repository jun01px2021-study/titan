/** The requests of a member's saved nameplates, frames and names (#1630). */
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type {
	LookPiece,
	LookPieceBody,
	LookPieceSaved,
	LookPieces,
} from "@hype/contracts/look-pieces";

import { api } from "@/lib/api-client";

const PIECES = "/api/flair/pieces";
export const PIECES_KEY = ["flair", "pieces"] as const;

const one = (id: string) => `${PIECES}/${encodeURIComponent(id)}`;

export const piecesApi = {
	create: (body: LookPieceBody) => api.post<LookPieceSaved>(PIECES, body),
	list: () => api.get<LookPieces>(PIECES),
	remove: (id: LookPiece["id"]) => api.delete<{ deleted: true }>(one(id)),
	save: (id: LookPiece["id"], body: LookPieceBody) =>
		api.put<LookPieceSaved>(one(id), body),
	wear: (id: LookPiece["id"]) =>
		api.post<{ equipped: FlairLoadout }>(`${one(id)}/wear`),
};
