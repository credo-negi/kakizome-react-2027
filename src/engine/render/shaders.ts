/** 頂点バッファを使わず、mm で指定した長方形を 1 枚描く */
export const RECT_VERTEX = `#version 300 es
precision highp float;
uniform vec4 u_rect;      // x, y, 幅, 高さ(mm)
uniform vec3 u_view;      // scale, x, y(CSS px)
uniform vec2 u_viewport;  // CSS px
out vec2 v_mm;
out vec2 v_uv;
void main() {
  v_uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  v_mm = u_rect.xy + v_uv * u_rect.zw;
  vec2 ndc = (v_mm * u_view.x + u_view.yz) / u_viewport * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}`

/**
 * 和紙。紙の座標(mm)と乱数種だけから決まる。
 *
 * 繰り返しの画像を敷かないので、大きな紙でも継ぎ目が出ず、拡大しても模様が動かない。
 * GPU による差が出ないよう、乱数は整数演算で作る。
 */
const NOISE_FUNCTIONS = `
uniform uint u_seed;
uniform float u_mmPerPx;  // 1 画素が紙の何 mm にあたるか

vec3 random3(ivec2 cell, uint salt) {
  // PCG3D(Jarzynski & Olano, "Hash Functions for GPU Rendering", 2020)
  uvec3 v = uvec3(uvec2(cell), salt ^ u_seed) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}

float slope(ivec2 cell, vec2 offset, uint salt) {
  float angle = random3(cell, salt).x * 6.2831853;
  return dot(vec2(cos(angle), sin(angle)), offset);
}

/** 勾配ノイズ。およそ -0.7..0.7。値を補間するノイズと違い、升目の形が見えにくい */
float noise(vec2 p, uint salt) {
  ivec2 cell = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 t = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = slope(cell, f, salt);
  float b = slope(cell + ivec2(1, 0), f - vec2(1, 0), salt);
  float c = slope(cell + ivec2(0, 1), f - vec2(0, 1), salt);
  float d = slope(cell + ivec2(1, 1), f - vec2(1, 1), salt);
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}

/** 重ねる模様の向きをずらし、縦横の癖を消す */
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);

/** 升目ごとに 1 本置いた、ゆるく曲がった繊維。cell と halfWidth は mm */
float fibres(vec2 p, float cell, float halfWidth, uint salt) {
  ivec2 base = ivec2(floor(p / cell));
  float result = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      ivec2 id = base + ivec2(x, y);
      vec3 place = random3(id, salt);
      vec3 shape = random3(id, salt + 1u);
      vec2 q = p - (vec2(id) + place.xy) * cell;
      float angle = place.z * 6.2831853;
      q = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q;
      q.y += (shape.x - 0.5) * 0.9 * q.x * q.x / cell;
      float reach = cell * mix(0.35, 0.85, shape.y);
      float d = length(vec2(max(abs(q.x) - reach, 0.0), q.y));
      // 1 画素より細くなったら、太さの代わりに薄さで表す
      float width = max(halfWidth, u_mmPerPx * 0.5);
      float line = (1.0 - smoothstep(width * 0.4, width * 1.4, d)) * halfWidth / width;
      result = max(result, line * mix(0.4, 1.0, shape.z));
    }
  }
  return result;
}

`

export const PAPER_FUNCTIONS = `
${NOISE_FUNCTIONS}
uniform vec4 u_texture;   // cloud, grain, fibre, longFibre(強さを掛けた値)
uniform vec3 u_tint;

/** rgb は紙の色、a は繊維による吸い込みの増減 */
vec4 paperAt(vec2 mm) {
  float tone = 0.0;
  float strands = 0.0;
  if (u_texture.x > 0.0) {
    vec2 q = TURN * mm;
    tone += (noise(q / 34.0, 1u) + 0.6 * noise(TURN * q / 13.0, 2u) + 0.4 * noise(TURN * TURN * q / 5.0, 5u)) * u_texture.x;
  }
  if (u_texture.y > 0.0) {
    // 画素より細かい模様は、ちらつく前に消す
    float fade = 1.0 - smoothstep(0.12, 0.45, u_mmPerPx);
    tone += (noise(TURN * mm / 0.6, 3u) + 0.7 * noise(mm / 0.27, 4u)) * u_texture.y * fade;
  }
  if (u_texture.z > 0.0) {
    strands += (fibres(mm, 3.1, 0.06, 10u) + fibres(mm, 4.7, 0.08, 20u)) * u_texture.z;
  }
  if (u_texture.w > 0.0) {
    strands += (fibres(mm, 23.0, 0.16, 30u) + fibres(mm, 31.0, 0.26, 40u) + 0.7 * fibres(mm, 13.0, 0.1, 50u)) * u_texture.w;
  }
  // 繊維は光を通しにくく、わずかに黄みのある影になる
  vec3 color = u_tint * (1.0 + tone) - strands * vec3(0.75, 0.9, 1.2);
  return vec4(clamp(color, 0.0, 1.0), strands);
}
`

export const PAPER_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_mm;
out vec4 color;
${PAPER_FUNCTIONS}
void main() { color = vec4(paperAt(v_mm).rgb, 1.0); }`

/** 画面と同じ位置の画素を写す。計算済みの紙に使う */
export const COPY_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_pixels;
out vec4 color;
void main() { color = texture(u_source, gl_FragCoord.xy / u_pixels); }`

export const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 u_size;
uniform float u_mmPerPx;
in vec2 v_mm;
out vec4 color;
void main() {
  vec2 d = max(max(-v_mm, v_mm - u_size), 0.0) / u_mmPerPx;
  float falloff = max(0.0, 1.0 - length(d) / 14.0);
  color = vec4(0.0, 0.0, 0.0, 0.13 * falloff * falloff * falloff);
}`

export const FLAT_FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 u_color;
out vec4 color;
void main() { color = u_color; }`

/** しずく形を 1 つずつ描く。墨のテクスチャは 1 行目が紙の上端、画面は上下が逆 */
export const DAB_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_belly;  // x, y, 半径(mm)
layout(location = 1) in vec3 a_tip;
layout(location = 2) in vec3 a_motion;  // 進む向き(x, y)、書き始めからの距離
layout(location = 3) in vec2 a_ink;     // かすれ、水気
uniform vec3 u_view;
uniform vec2 u_viewport;
uniform float u_upward;                // 画面へは -1、テクスチャへは 1
uniform float u_mmPerPx;
out vec2 v_mm;
flat out vec3 v_belly;
flat out vec3 v_tip;
flat out vec3 v_motion;
flat out vec2 v_ink;
void main() {
  float margin = u_mmPerPx + 0.2;
  vec2 low = min(a_belly.xy - a_belly.z, a_tip.xy - a_tip.z) - margin;
  vec2 high = max(a_belly.xy + a_belly.z, a_tip.xy + a_tip.z) + margin;
  v_motion = a_motion;
  v_ink = a_ink;
  v_mm = mix(low, high, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  v_belly = a_belly;
  v_tip = a_tip;
  vec2 ndc = (v_mm * u_view.x + u_view.yz) / u_viewport * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, ndc.y * u_upward, 0.0, 1.0);
}`

export const DAB_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform uint u_strokeSeed;
uniform float u_radius;     // 筆の太さの半分(mm)
uniform float u_tooth;      // 紙の粗さ
uniform float u_longFibre;  // 長い繊維の強さ
in vec2 v_mm;
flat in vec3 v_belly;
flat in vec3 v_tip;
flat in vec3 v_motion;
flat in vec2 v_ink;
out vec4 color;
${NOISE_FUNCTIONS}

/** 2 つの円と、その共通接線で囲んだ形までの距離。内側が負 */
float distanceToDab(vec2 p) {
  vec2 axis = v_tip.xy - v_belly.xy;
  float span = length(axis);
  float slant = v_belly.z - v_tip.z;
  // 穂先の円が腹の円に入っている間は、ただの円
  if (span <= abs(slant) + 1e-4) return length(p - v_belly.xy) - max(v_belly.z, v_tip.z);
  vec2 along = axis / span;
  vec2 q = p - v_belly.xy;
  vec2 local = vec2(abs(q.x * along.y - q.y * along.x), dot(q, along));
  float s = slant / span;
  float c = sqrt(1.0 - s * s);
  // 接線に沿った位置で、腹の円・接線・穂先の円のどれに近いかが決まる
  float w = local.y * c - local.x * s;
  if (w <= 0.0) return length(q) - v_belly.z;
  if (w >= span * c) return length(p - v_tip.xy) - v_tip.z;
  return local.x * c + local.y * s - v_belly.z;
}

void main() {
  float d = distanceToDab(v_mm);
  if (d > 0.2 + u_mmPerPx) discard;
  // 紙の凹凸で、縁がわずかに揺れる
  if (abs(d) < 0.8) d += (noise(v_mm / 0.9, 60u) + 0.6 * noise(v_mm / 0.35, 61u)) * 0.16 * u_tooth;
  float ink = clamp(0.5 - d / u_mmPerPx, 0.0, 1.0);

  float dryness = clamp(v_ink.x * u_tooth, 0.0, 0.84);
  if (dryness > 0.01 && ink > 0.0) {
    vec2 q = (v_mm - v_belly.xy) / u_radius;
    // 毛の筋。隣り合う Dab で同じ所に同じ筋が来るよう、進む向きに沿った位置は書き始めから通しで測る
    vec2 hair = vec2(dot(q, vec2(-v_motion.y, v_motion.x)), v_motion.z / u_radius + dot(q, v_motion.xy));
    float bristle = noise(vec2(hair.x * 9.0, hair.y * 0.3), u_strokeSeed) + 0.7 * noise(vec2(hair.x * 23.0, hair.y * 0.55), u_strokeSeed + 1u);
    float grain = noise(v_mm / 0.55, 62u) + 0.6 * noise(TURN * v_mm / 1.4, 63u);
    float level = 0.5 + 0.62 * bristle + 0.32 * grain;
    // 盛り上がった長い繊維には、かすれても墨が付く
    if (u_longFibre > 0.0) level += (fibres(v_mm, 23.0, 0.16, 30u) + fibres(v_mm, 31.0, 0.26, 40u)) * u_longFibre * 3.0;
    float width = 0.09;
    ink *= smoothstep(-width, width, level - mix(-width - 0.15, 1.05, dryness));
  }
  color = vec4(ink, ink * v_ink.y, 0.0, 0.0);
}`

/** 書き終えた 1 画を、にじみと合わせて、確定した墨に重ねる */
export const COMMIT_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform sampler2D u_halo;
uniform vec4 u_haloRect;   // にじみを計算した範囲(墨のテクスチャの画素)。幅が 0 ならにじみなし
uniform float u_density;
out vec4 color;
void main() {
  float ink = texelFetch(u_source, ivec2(gl_FragCoord.xy), 0).r;
  if (u_haloRect.z > 0.0) {
    // にじみは縦横半分の細かさ。使っている範囲の外には前の画の残りがあるので、内側だけを読む
    vec2 used = ceil(u_haloRect.zw / 2.0);
    vec2 pixel = (gl_FragCoord.xy - u_haloRect.xy) / 2.0;
    float wet = 0.0;
    for (int y = -1; y <= 1; y += 2) {
      for (int x = -1; x <= 1; x += 2) {
        vec2 at = clamp(pixel + vec2(x, y) * 1.5, vec2(0.5), used - 0.5);
        wet += texture(u_halo, at / vec2(textureSize(u_halo, 0))).r * 0.25;
      }
    }
    // 筆の通った芯より、にじんだ所を少し薄くする
    ink = max(ink, 0.8 * wet * (0.4 + 0.6 * wet));
  }
  color = vec4(ink * u_density);
}`

/** にじみの始まり。1 画の水気を、縦横半分の細かさに写す */
export const BLEED_START_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_origin;  // 範囲の左上(墨のテクスチャの画素)
out vec4 color;
void main() {
  vec2 pixel = u_origin + gl_FragCoord.xy * 2.0;
  color = vec4(texture(u_source, pixel / vec2(textureSize(u_source, 0))).g);
}`

/** 水気を 1 歩だけ周りに広げる。紙の繊維のむらで進みやすさが変わり、縁が不揃いになる */
export const BLEED_STEP_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_source;
uniform vec2 u_size;      // 使っている範囲(画素)
uniform vec2 u_originMm;
uniform float u_step;     // 1 歩の長さ(画素)
uniform float u_cost;     // 1 歩で失う水気
uniform float u_turn;
out vec4 color;
${NOISE_FUNCTIONS}
float wetAt(vec2 pixel) {
  return texture(u_source, clamp(pixel, vec2(0.5), u_size - 0.5) / vec2(textureSize(u_source, 0))).r;
}
void main() {
  vec2 mm = u_originMm + gl_FragCoord.xy * u_mmPerPx;
  // 細かいむらを強くすると、縁が毛羽立って見える
  float resistance = 1.0 + 0.45 * noise(mm / 1.3, 70u) + 1.3 * noise(TURN * mm / 4.5, 71u);
  float cost = u_cost * max(0.35, resistance);
  float wet = wetAt(gl_FragCoord.xy);
  for (int i = 0; i < 8; i++) {
    float angle = u_turn + float(i) * 0.78539816;
    wet = max(wet, wetAt(gl_FragCoord.xy + vec2(cos(angle), sin(angle)) * u_step) - cost);
  }
  color = vec4(wet);
}`

/** 確定した墨・書いている 1 画・その先端の仮の表示を合わせて色を付ける。乗算済みアルファ */
export const INK_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_ink;
uniform sampler2D u_stroke;
uniform sampler2D u_preview;
uniform vec3 u_color;
uniform vec3 u_paleColor;  // 薄い所の色
uniform float u_density;
uniform float u_opacity;  // お手本は薄く重ねる
uniform vec2 u_pixels;    // 0 なら仮の表示を使わない
uniform int u_taps;       // 縮小表示で線がちらつかないよう、縦横にこの数だけ読んで均す
in vec2 v_uv;
out vec4 color;
void main() {
  vec2 pixel = vec2(dFdx(v_uv.x), dFdy(v_uv.y));
  vec2 sum = vec2(0.0);
  for (int y = 0; y < u_taps; y++) {
    for (int x = 0; x < u_taps; x++) {
      vec2 uv = v_uv + ((vec2(x, y) + 0.5) / float(u_taps) - 0.5) * pixel;
      sum += vec2(texture(u_ink, uv).r, texture(u_stroke, uv).r);
    }
  }
  sum /= float(u_taps * u_taps);
  float stroke = sum.y;
  if (u_pixels.x > 0.0) stroke = max(stroke, texture(u_preview, gl_FragCoord.xy / u_pixels).r);
  float alpha = 1.0 - (1.0 - sum.x) * (1.0 - stroke * u_density);
  color = vec4(mix(u_paleColor, u_color, smoothstep(0.25, 0.95, alpha)), 1.0) * alpha * u_opacity;
}`

/** お手本の文字と画像。文字は乗算済みアルファ、画像は紙に掛け合わせる色を返す */
export const PICTURE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec3 u_color;
uniform float u_opacity;
uniform bool u_isMask;
in vec2 v_uv;
out vec4 color;
void main() {
  vec4 texel = texture(u_source, v_uv);
  color = u_isMask
    ? vec4(u_color, 1.0) * texel.a * u_opacity
    : vec4(mix(vec3(1.0), texel.rgb + (1.0 - texel.a), u_opacity), 1.0);
}`

/**
 * 落款。位置と欠けは印に対する割合で決まり、大きさを変えても同じ印に見える。
 * p は印の中心を原点とし、一辺を 1 とした位置。
 */
export const SEAL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_mask;
uniform vec3 u_color;
uniform vec3 u_place;  // 中心の x と y、大きさ(mm)
uniform vec2 u_turn;   // 向きの cos と sin
uniform bool u_isRound;
uniform bool u_isWhite;
in vec2 v_mm;
out vec4 color;
${NOISE_FUNCTIONS}
void main() {
  vec2 q = (v_mm - u_place.xy) / u_place.z;
  vec2 p = vec2(q.x * u_turn.x + q.y * u_turn.y, q.y * u_turn.x - q.x * u_turn.y);
  float soft = max(u_mmPerPx / u_place.z, 0.004);

  // 手で彫った縁のゆらぎ
  float wobble = noise(p * 9.0, 80u) * 0.012 + noise(p * 31.0, 81u) * 0.006;
  float corner = 0.05;
  vec2 outside = abs(p) - (0.48 - corner);
  float d = u_isRound
    ? length(p) - 0.48
    : length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0) - corner;
  d += wobble;
  float body = 1.0 - smoothstep(-soft, soft, d);

  vec2 rough = vec2(noise(p * 26.0, 82u), noise(p * 26.0, 83u)) * 0.006;
  float glyph = smoothstep(0.35, 0.65, texture(u_mask, p + rough + 0.5).r);
  float frame = smoothstep(-soft, soft, d + 0.05 + noise(p * 14.0, 84u) * 0.012);
  float ink = body * (u_isWhite ? 1.0 - glyph : max(glyph, frame));

  // 石の欠け。縁に多く、字の中には少ない
  float chip = noise(p * 6.5, 85u) + 0.5 * noise(p * 17.0, 86u);
  ink *= 1.0 - smoothstep(0.0, 0.05, chip - mix(0.62, 0.34, smoothstep(-0.08, 0.0, d)));
  // 印泥の付きむら
  float blotch = noise(p * 48.0, 87u) + 0.7 * noise(p * 95.0, 88u);
  ink *= 1.0 - 0.75 * smoothstep(0.52, 0.72, blotch);
  ink *= 0.93 + 0.1 * noise(p * 4.0, 89u);
  color = vec4(u_color, 1.0) * clamp(ink, 0.0, 1.0) * 0.94;
}`
