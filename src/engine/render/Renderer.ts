import type { BrushModel } from '../brush/model'
import type { Dab, GuideLine, PaperSurface, Seal, Size, Stroke, View } from '../types'
import { Bleed } from './Bleed'
import { DabPainter } from './DabPainter'
import { createProgram, createTarget, WebGLUnavailableError, type Program, type Target } from './gl'
import { InkLayer } from './InkLayer'
import { SealTextures } from './seal'
import { uploadPicture, type Picture, type TehonContent, type TehonPlace } from './tehon'
import { PAPER_TEXTURES } from './paperTextures'
import {
  COMMIT_FRAGMENT, COPY_FRAGMENT, FLAT_FRAGMENT, INK_FRAGMENT, PAPER_FRAGMENT, PICTURE_FRAGMENT, RECT_VERTEX, SEAL_FRAGMENT, SHADOW_FRAGMENT,
} from './shaders'

/** 表示領域。width と height は CSS ピクセル */
export type Viewport = Size & { pixelRatio: number }

const INK_COLOR = [0.078, 0.067, 0.059] as const
/** 淡墨の色。わずかに青みがある */
const PALE_INK_COLOR = [0.125, 0.135, 0.16] as const
/** お手本の色。先生が朱墨で書く手本にならう。テーマの色とは連動させない */
const TEHON_COLOR = [0.84, 0.25, 0.16] as const
/** 印泥の色。テーマの色とは連動させない */
const SEAL_COLOR = [0.78, 0.15, 0.11] as const
/** 印の見本の下地 */
const SEAL_SAMPLE_COLOR = [0.992, 0.984, 0.965] as const
/** お手本は薄く見せるだけなので、粗くしてメモリを節約する */
const TEHON_PIXELS = 3_000_000
/** 筆順の再生で書いていく線の、見える濃さ */
const PLAYBACK_OPACITY = 0.85
/** 下敷きの線が紙を透けて見える色。乗算済みアルファ */
const GUIDE_COLOR = [0.62, 0.21, 0.23].map((c) => c * 0.4).concat(0.4) as [number, number, number, number]
const GUIDE_WIDTH_PX = 1.25
/** 保存する画像での、下敷きの線の太さ(mm) */
const GUIDE_WIDTH_MM = 0.4
const SHADOW_PX = 14

/** #paintInk の、ふつうの墨と違う塗り方 */
type InkLook = { live?: Pick<LiveStroke, 'ink'> | null; hasPreview?: boolean; color?: readonly [number, number, number]; opacity?: number }

type Rect = readonly [x: number, y: number, width: number, height: number]
type Frame = { view: View; viewport: Viewport }

/** 書いている途中の 1 画 */
export type LiveStroke = Pick<Stroke, 'brush' | 'ink' | 'seed'> & {
  /** まだ確定していない先端。毎フレーム作り直す */
  tail: readonly Dab[]
}

/** 拡大中に、紙全体のどこを見ているかを示す小さな図。値は CSS px */
export type Overview = {
  rect: Rect
  /** 今見えている範囲(紙の上の mm) */
  visible: Rect
}

export type RenderOptions = {
  /** 動いている間は、紙の質感を半分の細かさで計算して軽くする */
  isMoving?: boolean
  live?: LiveStroke | null
  overview?: Overview | null
}

/** 保存する画像に、墨のほかに何を入れるか */
export type ImageOptions = {
  background: 'paper' | 'white' | 'none'
  hasGuides: boolean
}

/** 紙・下敷き・お手本・墨・落款を重ねて画面に描く */
export class Renderer {
  readonly #gl: WebGL2RenderingContext
  readonly #programs: Record<'shadow' | 'paper' | 'copy' | 'flat' | 'commit' | 'ink' | 'picture' | 'seal', Program>
  readonly #painter: DabPainter
  readonly #bleed: Bleed
  readonly #sealTextures: SealTextures
  /** 下から順に描く */
  readonly #stages: ((frame: Frame) => void)[]

  #surface: PaperSurface | null = null
  #guides: readonly GuideLine[] = []
  #ink: InkLayer | null = null
  #seals: readonly Seal[] = []
  #live: LiveStroke | null = null
  #tehon: { layer: InkLayer | null; picture: Picture | null } | null = null
  #tehonPlace: TehonPlace = { x: 0, y: 0, scale: 1, opacity: 1 }
  /** 筆順の再生で書いている線 */
  #playback: { layer: InkLayer; live: Pick<LiveStroke, 'ink'> | null } | null = null
  /** 書いている先端の仮の表示。画面と同じ大きさ */
  #preview: Target | null = null
  #paperCache: Target | null = null
  /** #paperCache を作ったときの条件。変わらなければ描き直さない */
  #paperCacheKey = ''

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
    if (!gl) throw new WebGLUnavailableError()
    this.#gl = gl
    this.#programs = {
      shadow: createProgram(gl, RECT_VERTEX, SHADOW_FRAGMENT),
      paper: createProgram(gl, RECT_VERTEX, PAPER_FRAGMENT),
      copy: createProgram(gl, RECT_VERTEX, COPY_FRAGMENT),
      flat: createProgram(gl, RECT_VERTEX, FLAT_FRAGMENT),
      commit: createProgram(gl, RECT_VERTEX, COMMIT_FRAGMENT),
      ink: createProgram(gl, RECT_VERTEX, INK_FRAGMENT),
      picture: createProgram(gl, RECT_VERTEX, PICTURE_FRAGMENT),
      seal: createProgram(gl, RECT_VERTEX, SEAL_FRAGMENT),
    }
    this.#sealTextures = new SealTextures(gl)
    this.#painter = new DabPainter(gl)
    this.#bleed = new Bleed(gl)
    this.#stages = [this.#drawShadow, this.#drawPaper, this.#drawGuides, this.#drawTehon, this.#drawInk, this.#drawSeals]
  }

  get #inkTools() {
    return { painter: this.#painter, commit: this.#programs.commit, bleed: this.#bleed }
  }

  setSurface(surface: PaperSurface): void {
    const previous = this.#surface?.size
    this.#surface = surface
    if (previous?.width === surface.size.width && previous.height === surface.size.height) {
      this.#ink?.setPaper(surface)
      return
    }
    this.#ink?.dispose()
    this.#ink = new InkLayer(this.#gl, surface.size, surface, this.#inkTools)
  }

  setGuides(guides: readonly GuideLine[]): void {
    this.#guides = guides
  }

  /** 墨を、渡されたストロークの列と同じ状態にする */
  setStrokes(strokes: readonly Stroke[]): void {
    this.#ink?.sync(strokes)
  }

  setSeals(seals: readonly Seal[]): void {
    this.#seals = seals
    this.#sealTextures.keep(seals)
  }

  /** お手本を替える。画面だけに出し、保存する画像には入れない */
  setTehon(content: TehonContent | null): void {
    this.stopPlayback()
    this.#tehon?.layer?.dispose()
    this.#tehon?.picture?.dispose()
    this.#tehon = null
    if (!content || this.#gl.isContextLost()) return
    if (content.kind === 'picture') {
      const picture = uploadPicture(this.#gl, content)
      this.#tehon = picture && { layer: null, picture }
      return
    }
    const layer = new InkLayer(this.#gl, content.size, content.paper, this.#inkTools, TEHON_PIXELS)
    layer.sync(content.strokes)
    this.#tehon = { layer, picture: null }
  }

  setTehonPlace(place: TehonPlace): void {
    this.#tehonPlace = place
  }

  /** 筆順の再生で、count 画目までを書き終えた状態にする */
  showPlayback(content: TehonContent & { kind: 'strokes' }, count: number): void {
    this.#playback ??= { layer: new InkLayer(this.#gl, content.size, content.paper, this.#inkTools, TEHON_PIXELS), live: null }
    this.#playback.live = null
    this.#playback.layer.sync(content.strokes.slice(0, count))
  }

  paintPlayback(dabs: readonly Dab[], stroke: Stroke): void {
    if (!this.#playback) return
    this.#playback.live = stroke
    this.#playback.layer.paintLive(dabs, stroke)
  }

  stopPlayback(): void {
    this.#playback?.layer.dispose()
    this.#playback = null
  }

  /** 筆の性質を変えて、書いた線をすべて描き直す。書き味の調整に使う */
  setBrushModel(model: BrushModel): void {
    this.#ink?.setModel(model)
  }

  paintLive(dabs: readonly Dab[], stroke: Pick<Stroke, 'brush' | 'seed'>): void {
    this.#ink?.paintLive(dabs, stroke)
  }

  clearLive(): void {
    this.#ink?.clearLive()
  }

  render(view: View, viewport: Viewport, { isMoving = false, live = null, overview = null }: RenderOptions = {}): void {
    const gl = this.#gl
    if (!this.#surface || gl.isContextLost()) return
    const frame = { view, viewport }
    this.#live = live
    this.#updatePaperCache(frame, isMoving ? 0.5 : 1)
    if (live) this.#updatePreview(frame, live)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    for (const stage of this.#stages) stage(frame)
    if (overview) this.#drawOverview(viewport, overview)
    gl.disable(gl.BLEND)
  }

  /** 紙の一部に strokes を書いた見本。画面と同じ計算で描く。size は mm、width は画素 */
  renderSample(
    strokes: readonly Stroke[],
    size: Size,
    width: number,
    surface: Omit<PaperSurface, 'size'> | null = this.#surface,
    maxPixels?: number,
  ): ImageData | null {
    const gl = this.#gl
    if (!surface || gl.isContextLost()) return null
    const height = Math.round((width * size.height) / size.width)
    const target = createTarget(gl, width, height, 'RGBA8')
    if (!target) return null
    const layer = new InkLayer(gl, size, surface, this.#inkTools, maxPixels)
    layer.sync(strokes)
    const scale = width / size.width
    const frame = { view: { scale, x: 0, y: 0 }, viewport: { width, height, pixelRatio: 1 } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, width, height)
    this.#shadePaper(surface, frame, [0, 0, size.width, size.height], 1 / scale)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.#paintInk(frame, layer)
    gl.disable(gl.BLEND)
    const pixels = new Uint8ClampedArray(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    layer.dispose()
    target.dispose()
    return new ImageData(flipRows(pixels, width * 4), width, height)
  }

  /** 保存する画像の大きさ(画素)。墨を置いている細かさのまま書き出す */
  get imageSize(): Size | null {
    if (!this.#ink) return null
    const { ink, size } = this.#ink
    return { width: ink.width, height: Math.floor((size.height * ink.width) / size.width + 1e-6) }
  }

  /** 保存する画像のうち、top 行目から rows 行。影や全体図は入れない */
  renderImageRows(top: number, rows: number, { background, hasGuides }: ImageOptions): ImageData | null {
    const gl = this.#gl
    const surface = this.#surface
    const layer = this.#ink
    if (!surface || !layer || gl.isContextLost()) return null
    const { width } = layer.ink
    const target = createTarget(gl, width, rows, 'RGBA8')
    if (!target) return null
    const scale = width / surface.size.width
    const frame = { view: { scale, x: 0, y: -top }, viewport: { width, height: rows, pixelRatio: 1 } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, width, rows)
    if (background === 'paper') this.#shadePaper(surface, frame, this.#paperRect(), 1 / scale)
    if (background === 'white') {
      gl.clearColor(1, 1, 1, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (hasGuides) this.#paintGuides(frame, GUIDE_WIDTH_MM)
    this.#paintInk(frame, layer)
    this.#drawSeals(frame)
    gl.disable(gl.BLEND)
    const pixels = new Uint8ClampedArray(width * rows * 4)
    gl.readPixels(0, 0, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    target.dispose()
    // 読み出している間に失われると、中身が空のまま返る
    if (gl.isContextLost()) return null
    if (background === 'none') unmultiply(pixels)
    return new ImageData(flipRows(pixels, width * 4), width, rows)
  }

  /** 印の見本。pixels 四方に、少し余白を付けて描く */
  renderSeal(seal: Seal, pixels: number): ImageData | null {
    const gl = this.#gl
    if (gl.isContextLost()) return null
    const target = createTarget(gl, pixels, pixels, 'RGBA8')
    if (!target) return null
    const side = seal.size * 1.15
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, pixels, pixels)
    gl.clearColor(...SEAL_SAMPLE_COLOR, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const frame = { view: { scale: pixels / side, x: 0, y: 0 }, viewport: { width: pixels, height: pixels, pixelRatio: 1 } }
    this.#paintSeal(frame, { ...seal, x: side / 2, y: side / 2 }, { width: side, height: side })
    gl.disable(gl.BLEND)
    this.#sealTextures.keep(this.#seals)
    const data = new Uint8ClampedArray(pixels * pixels * 4)
    gl.readPixels(0, 0, pixels, pixels, gl.RGBA, gl.UNSIGNED_BYTE, data)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    target.dispose()
    return new ImageData(flipRows(data, pixels * 4), pixels, pixels)
  }

  /** 質感の見本。pixels 四方を、1mm あたり scale 画素で描く */
  renderSwatch(surface: Omit<PaperSurface, 'size'>, pixels: number, scale: number): ImageData | null {
    const gl = this.#gl
    const target = createTarget(gl, pixels, pixels, 'RGBA8')
    if (!target) return null
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, pixels, pixels)
    const side = pixels / scale
    const frame = { view: { scale, x: 0, y: 0 }, viewport: { width: pixels, height: pixels, pixelRatio: 1 } }
    this.#shadePaper(surface, frame, [0, 0, side, side], 1 / scale)
    const data = new Uint8ClampedArray(pixels * pixels * 4)
    gl.readPixels(0, 0, pixels, pixels, gl.RGBA, gl.UNSIGNED_BYTE, data)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    target.dispose()
    return new ImageData(data, pixels, pixels)
  }

  /** 同じ canvas で作り直せるよう、コンテキスト自体は手放さない */
  dispose(): void {
    this.setTehon(null)
    this.setSeals([])
    this.#ink?.dispose()
    this.#paperCache?.dispose()
    this.#preview?.dispose()
    this.#painter.dispose()
    this.#bleed.dispose()
    for (const program of Object.values(this.#programs)) program.dispose()
  }

  #updatePreview({ view, viewport }: Frame, { tail, brush, seed }: LiveStroke): void {
    const gl = this.#gl
    const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight]
    if (this.#preview?.width !== width || this.#preview.height !== height) {
      this.#preview?.dispose()
      this.#preview = createTarget(gl, width, height, 'R8')
    }
    if (!this.#preview) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#preview.framebuffer)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.#painter.paint(
      tail,
      { strokeSeed: seed, brushSize: brush.size, paper: this.#surface! },
      { view, viewport, mmPerPx: 1 / (view.scale * viewport.pixelRatio), isScreen: true },
    )
  }

  #updatePaperCache({ view, viewport }: Frame, quality: number): void {
    const gl = this.#gl
    const surface = this.#surface!
    const width = Math.max(1, Math.round(gl.drawingBufferWidth * quality))
    const height = Math.max(1, Math.round(gl.drawingBufferHeight * quality))
    const { texture, textureStrength, seed, size } = surface
    const key = JSON.stringify([view, viewport, width, height, texture, textureStrength, seed, size])
    if (key === this.#paperCacheKey) return
    if (this.#paperCache?.width !== width || this.#paperCache.height !== height) {
      this.#paperCache?.dispose()
      this.#paperCache = createTarget(gl, width, height, 'RGBA8')
    }
    if (!this.#paperCache) return
    this.#paperCacheKey = key
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#paperCache.framebuffer)
    gl.viewport(0, 0, width, height)
    // 縁の画素が欠けないよう、紙より少し広く計算しておく
    const margin = 4 / view.scale
    this.#shadePaper(
      surface,
      { view, viewport },
      [-margin, -margin, size.width + 2 * margin, size.height + 2 * margin],
      1 / (view.scale * viewport.pixelRatio * quality),
    )
  }

  #shadePaper(surface: Omit<PaperSurface, 'size'>, frame: Frame, rect: Rect, mmPerPx: number): void {
    const gl = this.#gl
    const program = this.#programs.paper
    const { tint, cloud, grain, fibre, longFibre } = PAPER_TEXTURES[surface.texture]
    const strength = surface.textureStrength
    program.use()
    gl.uniform1ui(program.uniform('u_seed'), surface.seed)
    gl.uniform3f(program.uniform('u_tint'), ...tint)
    gl.uniform4f(program.uniform('u_texture'), cloud * strength, grain * strength, fibre * strength, longFibre * strength)
    gl.uniform1f(program.uniform('u_mmPerPx'), mmPerPx)
    this.#drawRect(program, frame, rect)
  }

  #drawRect(program: Program, { view, viewport }: Frame, rect: Rect): void {
    const gl = this.#gl
    gl.uniform4f(program.uniform('u_rect'), ...rect)
    gl.uniform3f(program.uniform('u_view'), view.scale, view.x, view.y)
    gl.uniform2f(program.uniform('u_viewport'), viewport.width, viewport.height)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  #paperRect(): Rect {
    const { width, height } = this.#surface!.size
    return [0, 0, width, height]
  }

  readonly #drawShadow = (frame: Frame): void => {
    const gl = this.#gl
    const program = this.#programs.shadow
    const { width, height } = this.#surface!.size
    const margin = SHADOW_PX / frame.view.scale
    program.use()
    gl.uniform2f(program.uniform('u_size'), width, height)
    gl.uniform1f(program.uniform('u_mmPerPx'), 1 / frame.view.scale)
    this.#drawRect(program, frame, [-margin, -margin, width + 2 * margin, height + 2 * margin])
  }

  readonly #drawPaper = (frame: Frame): void => {
    if (!this.#paperCache) return
    const gl = this.#gl
    const program = this.#programs.copy
    program.use()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.#paperCache.texture)
    gl.uniform2f(program.uniform('u_pixels'), gl.drawingBufferWidth, gl.drawingBufferHeight)
    this.#drawRect(program, frame, this.#paperRect())
  }

  // 拡大率に関わらず、画面上の太さを一定にする
  readonly #drawGuides = (frame: Frame): void => this.#paintGuides(frame, GUIDE_WIDTH_PX / frame.view.scale)

  /** width は mm */
  #paintGuides(frame: Frame, width: number): void {
    if (this.#guides.length === 0) return
    const program = this.#programs.flat
    program.use()
    this.#gl.uniform4f(program.uniform('u_color'), ...GUIDE_COLOR)
    for (const { x1, y1, x2, y2 } of this.#guides) {
      this.#drawRect(program, frame, [x1 - width / 2, y1 - width / 2, x2 - x1 + width, y2 - y1 + width])
    }
  }

  readonly #drawTehon = ({ view, viewport }: Frame): void => {
    if (!this.#tehon) return
    const gl = this.#gl
    const { x, y, scale, opacity } = this.#tehonPlace
    // お手本の座標から画面への変換。お手本は紙と違う大きさでもよい
    const frame: Frame = { view: { scale: view.scale * scale, x: view.x + x * view.scale, y: view.y + y * view.scale }, viewport }
    const { width, height } = this.#surface!.size
    const ratio = viewport.pixelRatio
    const [left, right] = [view.x * ratio, (view.x + width * view.scale) * ratio].map(Math.round) as [number, number]
    const [top, bottom] = [view.y * ratio, (view.y + height * view.scale) * ratio].map(Math.round) as [number, number]
    // 紙からはみ出した分は見せない
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(left, gl.drawingBufferHeight - bottom, Math.max(0, right - left), Math.max(0, bottom - top))
    const { layer, picture } = this.#tehon
    if (layer) this.#paintInk(frame, layer, { color: TEHON_COLOR, opacity })
    if (picture) this.#paintPicture(frame, picture, opacity)
    if (this.#playback) {
      const { layer: played, live } = this.#playback
      this.#paintInk(frame, played, { live, color: TEHON_COLOR, opacity: PLAYBACK_OPACITY })
    }
    gl.disable(gl.SCISSOR_TEST)
  }

  #paintPicture(frame: Frame, { texture, size, isMask }: Picture, opacity: number): void {
    const gl = this.#gl
    const program = this.#programs.picture
    program.use()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform3f(program.uniform('u_color'), ...TEHON_COLOR)
    gl.uniform1f(program.uniform('u_opacity'), opacity)
    gl.uniform1i(program.uniform('u_isMask'), isMask ? 1 : 0)
    // 写真は紙に掛け合わせ、写っている紙の白を消す
    if (!isMask) gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE)
    this.#drawRect(program, frame, [0, 0, size.width, size.height])
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  readonly #drawInk = (frame: Frame): void => {
    if (this.#ink) this.#paintInk(frame, this.#ink, { live: this.#live, hasPreview: this.#live !== null && this.#preview !== null })
  }

  #paintInk(frame: Frame, layer: InkLayer, { live = null, hasPreview = false, color, opacity = 1 }: InkLook = {}): void {
    const gl = this.#gl
    const program = this.#programs.ink
    const { ink, stroke, size } = layer
    program.use()
    for (const [unit, name, texture] of [
      [0, 'u_ink', ink.texture],
      [1, 'u_stroke', stroke.texture],
      [2, 'u_preview', hasPreview ? this.#preview!.texture : null],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(program.uniform(name), unit)
    }
    const texelsPerPixel = ink.width / (size.width * frame.view.scale * frame.viewport.pixelRatio)
    gl.uniform1i(program.uniform('u_taps'), Math.min(4, Math.max(1, Math.ceil(texelsPerPixel / 2))))
    gl.uniform3f(program.uniform('u_color'), ...(color ?? INK_COLOR))
    gl.uniform3f(program.uniform('u_paleColor'), ...(color ?? PALE_INK_COLOR))
    gl.uniform1f(program.uniform('u_opacity'), opacity)
    gl.uniform1f(program.uniform('u_density'), live?.ink.density ?? 0)
    gl.uniform2f(program.uniform('u_pixels'), hasPreview ? gl.drawingBufferWidth : 0, gl.drawingBufferHeight)
    this.#drawRect(program, frame, [0, 0, size.width, size.height])
    gl.activeTexture(gl.TEXTURE0)
  }

  readonly #drawSeals = (frame: Frame): void => {
    for (const seal of this.#seals) this.#paintSeal(frame, seal, this.#surface!.size)
  }

  /** 紙からはみ出した分は描かない */
  #paintSeal(frame: Frame, seal: Seal, paper: Size): void {
    const gl = this.#gl
    const program = this.#programs.seal
    const { x, y, size, angle, shape, style, seed, mask } = seal
    // 回しても、ゆらいだ縁まで入る大きさ
    const reach = size * 0.75
    const [left, top] = [Math.max(0, x - reach), Math.max(0, y - reach)]
    const [right, bottom] = [Math.min(paper.width, x + reach), Math.min(paper.height, y + reach)]
    if (right <= left || bottom <= top) return
    program.use()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.#sealTextures.get(mask))
    gl.uniform3f(program.uniform('u_color'), ...SEAL_COLOR)
    gl.uniform3f(program.uniform('u_place'), x, y, size)
    gl.uniform2f(program.uniform('u_turn'), Math.cos(angle), Math.sin(angle))
    gl.uniform1i(program.uniform('u_isRound'), shape === 'round' ? 1 : 0)
    gl.uniform1i(program.uniform('u_isWhite'), style === 'white' ? 1 : 0)
    gl.uniform1ui(program.uniform('u_seed'), seed)
    gl.uniform1f(program.uniform('u_mmPerPx'), 1 / (frame.view.scale * frame.viewport.pixelRatio))
    this.#drawRect(program, frame, [left, top, right - left, bottom - top])
  }

  #drawOverview(viewport: Viewport, { rect, visible }: Overview): void {
    const [x, y, width, height] = rect
    const scale = width / this.#surface!.size.width
    const onScreen: Frame = { view: { scale: 1, x: 0, y: 0 }, viewport }
    const fill = (area: Rect, color: readonly [number, number, number, number]) => {
      this.#programs.flat.use()
      this.#gl.uniform4f(this.#programs.flat.uniform('u_color'), ...color)
      this.#drawRect(this.#programs.flat, onScreen, area)
    }
    fill([x - 1, y - 1, width + 2, height + 2], [0, 0, 0, 0.35])
    fill(rect, [0.98, 0.97, 0.94, 1])
    if (this.#ink) this.#paintInk({ view: { scale, x, y }, viewport }, this.#ink, { live: this.#live })
    this.#drawSeals({ view: { scale, x, y }, viewport })
    const [left, top] = [x + visible[0] * scale, y + visible[1] * scale]
    const [w, h] = [visible[2] * scale, visible[3] * scale]
    for (const edge of [[left, top, w, 2], [left, top + h - 2, w, 2], [left, top, 2, h], [left + w - 2, top, 2, h]] as const) {
      fill(edge, [0.62, 0.21, 0.23, 1])
    }
  }
}

/** GPU は色にアルファを掛けた値で計算し、画像は掛けない値で持つ。戻さないと縁が黒ずむ */
function unmultiply(pixels: Uint8ClampedArray): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]!
    if (alpha === 0 || alpha === 255) continue
    for (let c = i; c < i + 3; c++) pixels[c] = (pixels[c]! * 255) / alpha
  }
}

/** WebGL は下の行から読み出すので、上下を戻す */
function flipRows(pixels: Uint8ClampedArray<ArrayBuffer>, stride: number): Uint8ClampedArray<ArrayBuffer> {
  const flipped = new Uint8ClampedArray(pixels.length)
  for (let from = 0, to = pixels.length - stride; to >= 0; from += stride, to -= stride) {
    flipped.set(pixels.subarray(from, from + stride), to)
  }
  return flipped
}
