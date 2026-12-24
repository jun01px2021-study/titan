import {
	type DrawingProps,
	GameScreen,
	HEIGHT,
	Part,
	WIDTH,
	Word,
} from "./shapes";

const W = 41;
const H = 13;
/** The space the drawing keeps free at each edge of the screen. */
const EDGE = 3;

/** How far along the free space `percent` of the screen is. */
const along = (percent: number, free: number) => EDGE + (percent / 100) * free;

/** The level HUD where the setting puts it: from the left, or from the top (#120). */
export function LevelHudPlace({ id, value }: DrawingProps) {
	const percent = Number(value);
	const x = id === "levelHudX" ? along(percent, WIDTH - W - 2 * EDGE) : EDGE;
	const y = id === "levelHudY" ? along(percent, HEIGHT - H - 2 * EDGE) : EDGE;
	return (
		<GameScreen>
			<Part h={H} on w={W} x={x} y={y}>
				<Word className="fill-brand-text" x={x + 4} y={y + 9.5}>
					Level 25
				</Word>
			</Part>
		</GameScreen>
	);
}
