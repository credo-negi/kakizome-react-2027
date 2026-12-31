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
export const PAPER_FUNCTIONS = `
uniform uint u_seed;
uniform vec4 u_texture;   // cloud, grain, fibre, longFibre(強さを掛けた値)
uniform vec3 u_tint;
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

/** 墨の濃度(R)に色を付ける。乗算済みアルファ */
export const INK_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec4 u_color;
in vec2 v_uv;
out vec4 color;
void main() { color = vec4(u_color.rgb, 1.0) * texture(u_source, v_uv).r; }`
