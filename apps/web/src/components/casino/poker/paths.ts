// The addresses the poker pages read and write (#848).
const API = "/api/casino/poker";

export const POKER_API = {
	cards: `${API}/cards`,
	history: `${API}/history`,
	leave: `${API}/leave`,
	mine: `${API}/mine`,
	moves: `${API}/moves`,
	sit: `${API}/sit`,
	sitOut: `${API}/sit-out`,
	table: API,
	topUp: `${API}/top-up`,
	verify: `${API}/verify`,
	verifyMine: `${API}/verify/mine`,
} as const;
