/**
 * The WebGL side of flame-renderer.ts: the box a flame is drawn in, the shader
 * on the shared canvas, and one pass of it over a sheet of flames.
 */

import type { FlameLook } from "./flame-renderer";
import { FRAGMENT, UNIFORMS, VERTEX } from "./flame-shader";
import { canvasFor, type FlameSheet } from "./flame-share";

/**
 * The canvas box around the avatar, in avatar widths: 0.45 to each side, 1.1
 * above its top, and down to 0.8 of its height. streak-fire.css sets the same
 * box (`.streak-fire`).
 */
export const FLAME_BOX = { above: 1.1, below: 0.8, side: 0.45 } as const;

export const BOX_WIDTH = 1 + FLAME_BOX.side * 2;
export const BOX_HEIGHT = FLAME_BOX.above + FLAME_BOX.below;

export type Rgb = [number, number, number];

/** Until its colour is read. */
export const ORANGE: Rgb = [1, 0.31, 0];

type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

export interface Stage {
	canvas: HTMLCanvasElement;
	gl: WebGLRenderingContext;
	/** It has been seen to draw fire. */
	proven: boolean;
	uniforms: Uniforms;
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
	const shader = gl.createShader(type);
	if (!shader) {
		return null;
	}
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

export function buildStage(canvas: HTMLCanvasElement): Stage | null {
	const gl = canvas.getContext("webgl", {
		alpha: true,
		antialias: false,
		depth: false,
		// Without a graphics card the browser would draw this on the processor,
		// and the page waited seconds for it (#1459). It then refuses, and
		// flame-cpu.ts paints the fire within a set time a frame.
		failIfMajorPerformanceCaveat: true,
		powerPreference: "low-power",
		premultipliedAlpha: true,
		stencil: false,
	});
	// The rising noise needs highp: at mediump it breaks into blocks after a
	// few seconds on the clock.
	const precise = gl?.getShaderPrecisionFormat(
		gl.FRAGMENT_SHADER,
		gl.HIGH_FLOAT
	);
	if (!(gl && precise && precise.precision > 0)) {
		return null;
	}
	const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
	const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
	const program = gl.createProgram();
	if (!(vertex && fragment && program)) {
		return null;
	}
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		return null;
	}
	// biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook
	gl.useProgram(program);
	// One triangle that covers the whole viewport.
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW
	);
	const at = gl.getAttribLocation(program, "a");
	gl.enableVertexAttribArray(at);
	gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
	gl.disable(gl.BLEND);
	gl.enable(gl.SCISSOR_TEST);
	gl.clearColor(0, 0, 0, 0);
	const uniforms = {} as Uniforms;
	for (const name of UNIFORMS) {
		uniforms[name] = gl.getUniformLocation(program, name);
	}
	return { canvas, gl, proven: false, uniforms };
}

/** The shader runs but leaves the fire empty: a driver fault. Checked once. */
function drawsNothing({ gl }: Stage, x: number, y: number): boolean {
	const pixel = new Uint8Array(4);
	gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
	return pixel[3] === 0;
}

interface Look {
	color: Rgb | null;
	look: FlameLook;
	seed: number;
}

/**
 * One pass of the shader over a sheet, each picture in its own corner. Returns
 * false when it turns out that WebGL does not draw here.
 */
export function paintSheet(
	target: Stage,
	sheet: FlameSheet<{ first: Look; height: number; width: number }>,
	page: { light: boolean; seconds: number }
): boolean {
	const { canvas, gl, uniforms } = target;
	const size = canvasFor(canvas, sheet);
	if (size !== canvas) {
		canvas.width = size.width;
		canvas.height = size.height;
	}
	gl.scissor(0, 0, canvas.width, canvas.height);
	gl.clear(gl.COLOR_BUFFER_BIT);
	gl.uniform1f(uniforms.uTime, page.seconds);
	gl.uniform1f(uniforms.uLight, page.light ? 1 : 0);
	for (const { item, x, y } of sheet.cells) {
		const { first, height, width } = item;
		const { color, look, seed } = first;
		// WebGL counts rows from the bottom, the 2D canvas from the top.
		const bottom = canvas.height - y - height;
		const avatar = width / BOX_WIDTH;
		const middle = x + width / 2;
		gl.viewport(x, bottom, width, height);
		gl.scissor(x, bottom, width, height);
		gl.uniform2f(
			uniforms.uCenter,
			middle,
			bottom + (FLAME_BOX.below - 0.5) * avatar
		);
		gl.uniform1f(uniforms.uRadius, avatar / 2);
		gl.uniform1f(uniforms.uSeed, seed);
		gl.uniform3f(uniforms.uColor, ...(color ?? ORANGE));
		gl.uniform1f(uniforms.uHeight, look.height);
		gl.uniform1f(uniforms.uSpeed, look.speed);
		gl.uniform1f(uniforms.uPower, look.power);
		gl.uniform1f(uniforms.uSparks, look.sparks);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		if (!target.proven) {
			// Just above the avatar's rim there is always fire.
			const rim = bottom + (FLAME_BOX.below + 0.02) * avatar;
			if (drawsNothing(target, Math.round(middle), Math.round(rim))) {
				return false;
			}
			target.proven = true;
		}
	}
	return true;
}
