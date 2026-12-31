export class WebGLUnavailableError extends Error {
  override name = 'WebGLUnavailableError'
}

export type Program = {
  use: () => void
  uniform: (name: string) => WebGLUniformLocation | null
  dispose: () => void
}

export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const program = gl.createProgram()
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)
  // コンテキストを失っている間は必ず失敗する。復帰後に作り直すので、エラーにしない
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = [gl.getProgramInfoLog(program), ...shaders.map((shader) => gl.getShaderInfoLog(shader))]
    throw new Error(`シェーダーを作れません: ${log.filter(Boolean).join('\n')}`)
  }
  for (const shader of shaders) gl.deleteShader(shader)

  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    use: () => gl.useProgram(program),
    uniform(name) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
      return locations.get(name)!
    },
    dispose: () => gl.deleteProgram(program),
  }
}

/** 描き込めるテクスチャ */
export type Target = {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
  width: number
  height: number
  dispose: () => void
}

/** 確保できなければ null を返す */
export function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  format: 'R8' | 'RG8' | 'RGBA8',
): Target | null {
  while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) {
    // 以前のエラーを、今回の失敗と取り違えないように読み捨てる
  }
  const texture = gl.createTexture()
  const framebuffer = gl.createFramebuffer()
  const dispose = () => {
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
  }
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl[format], width, height)
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  const isReady =
    gl.getError() === gl.NO_ERROR && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  if (isReady) {
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  if (isReady && gl.getError() === gl.NO_ERROR) return { texture, framebuffer, width, height, dispose }
  dispose()
  return null
}
