import { STAKES_CLOSED } from "@hype/contracts/casino-stakes";
import { DomainError } from "@hype/contracts/errors";

import { valueStakesOpen } from "../../lib/value-stakes";

/** Domain error thrown by coinflip/jackpot services; routes map it to HttpError. */
export class CoinflipError extends DomainError {
	declare readonly status: 400 | 403 | 404 | 409;
	constructor(
		code: string,
		message: string,
		status: 400 | 403 | 404 | 409 = 400
	) {
		super(status, code, message);
		this.name = "CoinflipError";
	}
}

/** Refuse a new item stake while they are closed (#1770); nothing is taken. */
export function assertItemStakesOpen(): void {
	if (!valueStakesOpen()) {
		throw new CoinflipError(
			STAKES_CLOSED,
			"This game is closed while its stakes change to Lucky Coins. Your items were not taken.",
			409
		);
	}
}
