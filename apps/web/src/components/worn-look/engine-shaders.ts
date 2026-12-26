// The game's character shading for the worn look viewer (engine.ts): the
// fixed light rig and the GLSL that draws a figure with it.

import { Color, Vector3 } from "three";

// The game's character lighting ("Illustrative Rendering in Team Fortress 2",
// Valve 2007), not a physical model: albedo * (ambient cube + lights through
// the lightwarp) + masked highlights + a rim. The lights are fixed to the
// camera, so the face stays lit while the figure turns. Directions point TO
// the light, in view space.
export const RIG = {
	ambient: [
		new Color(0.13, 0.15, 0.2),
		new Color(0.17, 0.16, 0.16),
		new Color(0.27, 0.29, 0.35),
		new Color(0.09, 0.08, 0.08),
		new Color(0.17, 0.17, 0.19),
		new Color(0.14, 0.14, 0.17),
	],
	colors: [
		new Color(1.0, 0.94, 0.86).multiplyScalar(0.6),
		new Color(0.6, 0.72, 0.92).multiplyScalar(0.13),
		new Color(1.0, 0.96, 0.9).multiplyScalar(0.5),
		new Color(0.82, 0.9, 1.0).multiplyScalar(0.35),
	],
	dirs: [
		new Vector3(-0.72, 0.58, 0.42),
		new Vector3(0.9, -0.05, 0.4),
		new Vector3(0.8, 0.5, -0.7),
		new Vector3(-0.8, 0.5, -0.65),
	].map((v) => v.normalize()),
	// The two back lights are much stronger for highlights: that draws the
	// bright edge around the silhouette.
	spec: [
		new Color(1.0, 0.94, 0.86).multiplyScalar(0.6),
		new Color(0.6, 0.72, 0.92).multiplyScalar(0.15),
		new Color(1.0, 0.96, 0.9).multiplyScalar(3.2),
		new Color(0.82, 0.9, 1.0).multiplyScalar(2.2),
	],
	// The same for what the game gives no bright edge ($rimlight).
	specPlain: [
		new Color(1.0, 0.94, 0.86).multiplyScalar(0.6),
		new Color(0.6, 0.72, 0.92).multiplyScalar(0.15),
		new Color(1.0, 0.96, 0.9).multiplyScalar(0.8),
		new Color(0.82, 0.9, 1.0).multiplyScalar(0.55),
	],
};

export const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec3 vViewPosition;
varying vec3 vNormal;
varying vec2 vUv;
#ifdef HEAD_ONLY
attribute float headShare;
varying float vHeadShare;
#endif
void main() {
	vUv = uv;
	#ifdef HEAD_ONLY
		vHeadShare = headShare;
	#endif
	#include <beginnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	vNormal = normalize(transformedNormal);
	#include <begin_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = -mvPosition.xyz;
}`;

export const FRAG = /* glsl */ `
uniform sampler2D map;
uniform sampler2D bumpMap;
uniform sampler2D warpMap;
uniform sampler2D expMap;
uniform sampler2D illumMap;
uniform sampler2D envMap;
uniform vec3 uLightDir[4];
uniform vec3 uLightColor[4];
uniform vec3 uSpecColor[4];
uniform vec3 uAmbient[6];
uniform vec3 uTint;
uniform vec3 uWash;
uniform vec3 uFresnelRanges;
uniform vec3 uEnvTint;
uniform vec2 uEnvLook;
uniform float uPhongExp, uPhongBoost, uRimExp, uRimBoost, uAlphaCutoff, uOpacity;
varying vec3 vViewPosition;
varying vec3 vNormal;
varying vec2 vUv;
#ifdef HEAD_ONLY
varying float vHeadShare;
#endif
#include <clipping_planes_pars_fragment>

vec3 ambientCube(vec3 n) {
	vec3 sq = n * n;
	vec3 pos = step(0.0, n);
	return sq.x * mix(uAmbient[1], uAmbient[0], pos.x)
		+ sq.y * mix(uAmbient[3], uAmbient[2], pos.y)
		+ sq.z * mix(uAmbient[5], uAmbient[4], pos.z);
}

#ifdef HAS_ENV
// What a material of its own reflection mirrors in direction r (view space).
// The picture has the six faces of the game's cube map in a row, and the game
// has x ahead (to the viewer) and z up.
vec3 reflection(vec3 r) {
	vec3 d = (vec4(r, 0.0) * viewMatrix).zxy;
	vec3 a = abs(d);
	vec3 face; // place on the face, and its number
	float most;
	if (a.x >= a.y && a.x >= a.z) {
		most = a.x;
		face = d.x > 0.0 ? vec3(-d.z, -d.y, 0.0) : vec3(d.z, -d.y, 1.0);
	} else if (a.y >= a.z) {
		most = a.y;
		face = d.y > 0.0 ? vec3(d.x, d.z, 2.0) : vec3(d.x, -d.z, 3.0);
	} else {
		most = a.z;
		face = d.z > 0.0 ? vec3(d.x, -d.y, 4.0) : vec3(-d.x, -d.y, 5.0);
	}
	// Not past the middle of the outer pixels: the next face lies there.
	float edge = 0.5 / float(textureSize(envMap, 0).y);
	vec2 at = clamp(face.xy / most * 0.5 + 0.5, edge, 1.0 - edge);
	vec3 c = texture2D(envMap, vec2((face.z + at.x) / 6.0, at.y)).rgb;
	c = mix(c, c * c, uEnvLook.x); // $envmapcontrast
	return mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uEnvLook.y);
}
#endif

mat3 tangentFrame(vec3 eyePos, vec3 n, vec2 uv) {
	vec3 q0 = dFdx(eyePos), q1 = dFdy(eyePos);
	vec2 st0 = dFdx(uv), st1 = dFdy(uv);
	vec3 q1perp = cross(q1, n), q0perp = cross(n, q0);
	vec3 t = q1perp * st0.x + q0perp * st1.x;
	vec3 b = q1perp * st0.y + q0perp * st1.y;
	float det = max(dot(t, t), dot(b, b));
	float scale = det == 0.0 ? 0.0 : inversesqrt(det);
	return mat3(t * scale, b * scale, n);
}

void main() {
	#include <clipping_planes_fragment>
	#ifdef HEAD_ONLY
		// The head view keeps only what moves with the head.
		if (vHeadShare < 0.5) discard;
	#endif
	vec4 texel = vec4(1.0);
	#ifdef HAS_MAP
		texel = texture2D(map, vUv);
	#endif
	vec3 albedo = texel.rgb;
	#ifdef TINT
		#ifdef TINT_WHOLE
			albedo *= uTint;
		#else
			albedo = mix(albedo, albedo * uTint, texel.a);
		#endif
	#endif
	#ifdef WASH
		albedo *= uWash;
	#endif
	float alpha = 1.0;
	#ifdef USE_ALPHA
		alpha = texel.a * uOpacity;
		if (alpha < uAlphaCutoff) discard;
	#endif

	vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
	float specMask = 1.0;
	#ifdef HAS_BUMP
		vec4 bump = texture2D(bumpMap, vUv);
		vec3 tn = bump.xyz * 2.0 - 1.0;
		tn.y = -tn.y; // the game's normal maps have green pointing down
		n = normalize(tangentFrame(-vViewPosition, n, vUv) * tn);
		specMask = bump.a;
	#endif
	#ifdef BASE_ALPHA_PHONG_MASK
		specMask = texel.a;
	#endif
	float specExp = uPhongExp;
	float rimMask = 1.0;
	#ifdef HAS_EXP
		vec4 e = texture2D(expMap, vUv);
		specExp = 1.0 + 149.0 * e.r;
		#ifdef RIM_MASK
			rimMask = e.a;
		#endif
	#endif

	vec3 v = normalize(vViewPosition);
	vec3 r = reflect(-v, n);
	float nv = clamp(dot(n, v), 0.0, 1.0);

	vec3 diffuse = ambientCube(n);
	vec3 spec = vec3(0.0);
	vec3 rim = vec3(0.0);
	for (int i = 0; i < 4; i++) {
		float ndl = dot(n, uLightDir[i]);
		#ifdef HAS_WARP
			diffuse += uLightColor[i] * 2.0 * texture2D(warpMap, vec2(ndl * 0.5 + 0.5, 0.5)).rgb;
		#else
			#ifdef HALF_LAMBERT
				float hl = ndl * 0.5 + 0.5;
				diffuse += uLightColor[i] * hl * hl;
			#else
				diffuse += uLightColor[i] * clamp(ndl, 0.0, 1.0);
			#endif
		#endif
		float sat = clamp(ndl, 0.0, 1.0);
		float rl = clamp(dot(r, uLightDir[i]), 0.0, 1.0);
		spec += uSpecColor[i] * pow(rl, specExp) * sat;
		rim += uSpecColor[i] * pow(rl, uRimExp) * sat;
	}
	vec3 color = albedo * diffuse;
	#ifdef SELF_ILLUM
		vec3 illum = vec3(texel.a);
		#ifdef HAS_ILLUM
			illum = texture2D(illumMap, vUv).rgb;
		#endif
		color = mix(color, albedo, illum);
	#endif
	vec3 shine = vec3(0.0); // on top of what glows, as in the game
	#ifdef PHONG
		float f = 1.0 - nv;
		f *= f;
		float fresnel = f > 0.5
			? mix(uFresnelRanges.y, uFresnelRanges.z, 2.0 * f - 1.0)
			: mix(uFresnelRanges.x, uFresnelRanges.y, 2.0 * f);
		spec *= specMask * fresnel * uPhongBoost;
		#ifdef RIM
			float rimFresnel = pow(1.0 - nv, 4.0);
			float rimMul = rimMask * rimFresnel;
			spec = max(spec, rim * rimMul);
			vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
			spec += ambientCube(-v) * uRimBoost * clamp(rimMul * dot(n, up), 0.0, 1.0);
		#endif
		shine += spec;
	#endif
	#ifdef HAS_ENV
		float envMask = 1.0;
		#ifdef ENV_MASK_BASE
			envMask = 1.0 - texel.a;
		#endif
		shine += reflection(r) * uEnvTint * envMask;
	#endif
	color += shine;
	#ifdef GLOW
		// Light that is added hides what is behind it as far as it is bright.
		alpha = clamp(max(alpha, max(shine.r, max(shine.g, shine.b))), 0.0, 1.0);
	#endif
	gl_FragColor = vec4(color, alpha);
	#include <colorspace_fragment>
}`;
