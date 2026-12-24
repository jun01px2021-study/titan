// Which of the moving tiles on the screen move now: a few at a time, so a wall
// of poses stays smooth. One that has played through lets the next one go, and
// the one under the pointer goes first.

export interface Player {
	start: () => void;
	stop: () => void;
}

/** How many tiles move at once. */
const AT_ONCE = 4;

export function createTurns(most = AT_ONCE) {
	/** The first of each has been there longest. */
	const playing: Player[] = [];
	const waiting: Player[] = [];

	const drop = (list: Player[], player: Player): boolean => {
		const at = list.indexOf(player);
		if (at >= 0) {
			list.splice(at, 1);
		}
		return at >= 0;
	};
	const start = (player: Player) => {
		playing.push(player);
		player.start();
	};
	const next = () => {
		const player = playing.length < most ? waiting.shift() : undefined;
		if (player) {
			start(player);
		}
	};

	return {
		/** Moves now, in the place of the one that has moved longest. */
		first(player: Player) {
			if (!drop(waiting, player)) {
				return;
			}
			const longest = playing.length < most ? undefined : playing.shift();
			if (longest) {
				longest.stop();
				waiting.unshift(longest);
			}
			start(player);
		},
		/** It is on the screen. */
		join(player: Player) {
			if (!(playing.includes(player) || waiting.includes(player))) {
				waiting.push(player);
				next();
			}
		},
		/** It is off the screen. */
		leave(player: Player) {
			drop(waiting, player);
			if (drop(playing, player)) {
				player.stop();
				next();
			}
		},
		/** It has played through: it goes on unless another one waits. */
		pass(player: Player) {
			if (waiting.length > 0 && drop(playing, player)) {
				player.stop();
				waiting.push(player);
				next();
			}
		},
	};
}
