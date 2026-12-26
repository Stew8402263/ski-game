// Can this phone draw the clipmap? Rather than trust a list of features, it
// tries: a tiny throwaway canvas draws one pixel the same way the ground is
// drawn (a 32-bit float height read in the vertex shader, a 16-bit float
// slope read smoothly in the pixel shader) and looks at the result.

const vertex = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D h;
  void main() {
    float y = texelFetch(h, ivec2(1, 0), 0).r;
    gl_Position = vec4(abs(y - 280.123) < 0.0001 ? 0.0 : 5.0, 0.0, 0.0, 1.0);
    gl_PointSize = 1.0;
  }`;
const fragment = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D s; out vec4 c;
  void main() { vec2 v = texture(s, vec2(0.5)).rg; c = vec4(v, 0.0, 1.0); }`;

/**
 * @param {number} width @param {number} height the biggest texture's size
 * @returns {boolean} (true where there's no screen at all, so the tests can run)
 */
export function canDrawClipmap(width, height) {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false });
    if (!gl) return false;
    try { return test(gl, Math.max(width, height)); } finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  } catch { return false; }
}

/** @param {WebGL2RenderingContext} gl @param {number} size */
function test(gl, size) {
  if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < size || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) return false;
  const program = gl.createProgram();
  for (const [type, source] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]])) {
    const shader = /** @type {WebGLShader} */ (gl.createShader(type));
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);
  const texture = (/** @type {number} */ unit, /** @type {string} */ name, /** @type {number} */ filter, /** @type {() => void} */ fill) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    fill();
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  };
  texture(0, 'h', gl.NEAREST, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 2, 1, 0, gl.RED, gl.FLOAT, new Float32Array([0, 280.123])));
  // Halfway between (0, 1) and (1, 0): only smooth reading gives 0.5 and 0.5.
  texture(1, 's', gl.LINEAR, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 2, 1, 0, gl.RG, gl.HALF_FLOAT, new Uint16Array([0, 0x3c00, 0x3c00, 0])));
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.POINTS, 0, 1);
  const px = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return gl.getError() === gl.NO_ERROR && Math.abs(px[0] - 128) < 4 && Math.abs(px[1] - 128) < 4 && px[3] === 255;
}
