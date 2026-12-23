/** Everything is drawn into textures first, so the canvas needs no depth or smoothing of its own. */
export const CONTEXT: WebGLContextAttributes = { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }

/** The averaged light needs WebGL 2 and pictures that hold more than 8 bits per colour. The scene then draws in this same context. */
export function supports3d(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('webgl2', CONTEXT)
  return context?.getExtension('EXT_color_buffer_float') != null
}
