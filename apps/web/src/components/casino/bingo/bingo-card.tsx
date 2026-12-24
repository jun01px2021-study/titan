import type { BingoCard } from "@hype/contracts/bingo";
import {
	BINGO_LETTERS,
	BINGO_SIZE,
	bingoLineCells,
	bingoMarks,
	bingoMissing,
} from "@hype/contracts/bingo-rules";
import { StarIcon } from "lucide-react";

import "./bingo.css";

const ROWS = Array.from({ length: BINGO_SIZE }, (_, row) => row);

function missingText(full: number, line: number, lineOpen: boolean): string {
	if (full === 0) {
		return "Full card!";
	}
	if (!lineOpen) {
		return `${full} to go for a full card`;
	}
	return line === 0 ? "Full line!" : `${line} to go for a line`;
}

function Cell({
	inLine,
	latest,
	marked,
	number,
}: {
	inLine: boolean;
	latest: boolean;
	marked: boolean;
	number: number;
}) {
	return (
		<td
			className="bingo-cell"
			data-latest={latest || undefined}
			data-line={inLine || undefined}
			data-marked={marked || undefined}
		>
			{number === 0 ? (
				<>
					<StarIcon aria-hidden className="mx-auto size-5 fill-current" />
					<span className="sr-only">Free</span>
				</>
			) : (
				number
			)}
			{marked && number > 0 ? <span className="sr-only">, marked</span> : null}
		</td>
	);
}

/** One card. It marks itself with the numbers that are out. */
export function BingoCardView({
	card,
	drawn,
	lineOpen,
}: {
	card: BingoCard;
	/** The numbers that are out, in their order. */
	drawn: readonly number[];
	/** Nobody has the first line yet. */
	lineOpen: boolean;
}) {
	const marks = bingoMarks(card.cells, new Set(drawn));
	const lines = bingoLineCells(marks);
	const missing = bingoMissing(marks);
	const latest = drawn.at(-1);
	const close = drawn.length > 0 && (lineOpen ? missing.line : missing.full);
	return (
		<div
			className="bingo-card"
			data-close={close === 1 || undefined}
			data-full={missing.full === 0 || undefined}
		>
			<table className="bingo-grid">
				<caption className="sr-only">Card {card.number}</caption>
				<thead>
					<tr>
						{BINGO_LETTERS.map((letter) => (
							<th
								className="bingo-head"
								data-letter={letter}
								key={letter}
								scope="col"
							>
								{letter}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{ROWS.map((row) => (
						<tr key={row}>
							{BINGO_LETTERS.map((letter, col) => {
								const at = row * BINGO_SIZE + col;
								const number = card.cells[at] ?? 0;
								return (
									<Cell
										inLine={lines.has(at)}
										key={letter}
										latest={number > 0 && number === latest}
										marked={marks[at] ?? false}
										number={number}
									/>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
			<p className="bingo-card-foot">
				<span>Card {card.number}</span>
				{drawn.length > 0 ? (
					<span className="font-semibold">
						{missingText(missing.full, missing.line, lineOpen)}
					</span>
				) : null}
			</p>
		</div>
	);
}
