"use client";

// Data of /admin/board (#497): the address-bar filters, the board itself and
// moving a card. The markup lives in ./board.tsx and ./board-card.tsx.
import type {
	BoardMoveInput,
	BoardMoveResponse,
	BoardResponse,
} from "@hype/contracts/staff-board";
import {
	keepPreviousData,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import { useReportWrite } from "@/components/admin/bug-reports/use-bug-reports";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import {
	BOARD_FILTER_DEFAULTS,
	BOARD_KEY,
	type BoardFilterKey,
	type BoardFilters,
	type BoardShown,
	FIRST_SHOWN,
	readBoardFilters,
} from "./board-text";

const PATH = "/api/admin/board";
const REFRESH_MS = 60_000;

/** The board's filters from the address bar (checked), and their setter. */
export function useBoardFilters(): [
	BoardFilters,
	(patch: Partial<Record<BoardFilterKey, string>>) => void,
] {
	const [raw, setFilters] = useUrlFilters(BOARD_FILTER_DEFAULTS);
	return [readBoardFilters(raw), setFilters];
}

/** Kept while the console is open: Back from an item finds the same cards. */
let lastShown = FIRST_SHOWN;
const keepShown = (next: BoardShown) => {
	lastShown = next;
};

/** How many cards each column shows. */
export function useBoardShown(): [BoardShown, (next: BoardShown) => void] {
	const [shown, setShown] = useState(lastShown);
	return [
		shown,
		(next) => {
			keepShown(next);
			setShown(next);
		},
	];
}

/** The board, read again every minute. */
export function useBoardQuery({ q, source }: BoardFilters, shown: BoardShown) {
	const asked = { limit: Math.max(...Object.values(shown)), q, source };
	return useQuery({
		// The cards stay while a filter changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: () => api.get<BoardResponse>(PATH, asked),
		queryKey: [...BOARD_KEY, "list", asked],
		refetchInterval: livePoll(REFRESH_MS),
	});
}

/** Moves a card; refused or not, the board is read again. */
export function useBoardMove(onDone: (moved: BoardMoveResponse) => void) {
	const client = useQueryClient();
	return useReportWrite(
		BOARD_KEY,
		async (input: BoardMoveInput, key) => {
			try {
				return await api.post<BoardMoveResponse>(`${PATH}/move`, input, {
					idempotencyKey: key,
				});
			} catch (error) {
				// Most often someone else moved it first: show where it is now.
				client.invalidateQueries({ queryKey: [...BOARD_KEY, "list"] });
				throw error;
			}
		},
		onDone
	);
}
