import * as THREE from 'three'

const FONT = "'Saira Condensed', sans-serif"

// Words as wide as they need to be, with a dark edge so they read on anything. `ratio` is
// the width over the height.
export function signTexture(text: string, color: string, { isItalic = false, edge = 'rgba(4, 10, 8, .8)' } = {}): { texture: THREE.Texture; ratio: number } {
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')!
  const font = `${isItalic ? 'italic ' : ''}800 72px ${FONT}`
  pen.font = font
  canvas.width = Math.ceil(pen.measureText(text).width) + 40
  canvas.height = 96
  // Changing the size clears the font.
  pen.font = font
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineJoin = 'round'
  pen.lineWidth = 12
  pen.strokeStyle = edge
  pen.strokeText(text, canvas.width / 2, 51)
  pen.fillStyle = color
  pen.fillText(text, canvas.width / 2, 51)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return { texture, ratio: canvas.width / canvas.height }
}

// White words painted on the grass.
export function paintedTexture(text: string, width: number, height: number, size: number, spacing: number): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#fff'
  pen.font = `800 ${size}px ${FONT}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.letterSpacing = `${spacing}px`
  pen.fillText(text, (width + spacing) / 2, height * 0.55)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
