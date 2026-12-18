// SPDX-License-Identifier: MIT
import { Mesh } from '../../../public/art/mesh.js'
import { drawOperator } from '../../../public/art/actors.js'
import { exportChoices } from './choices.mjs'

// Freeze the game's public cosmetic mesh at t=0 in hero pose. The preview
// uses the kit's software lighting, omitting the scene's halos and effects.
export function operatorModel({ suit, shell, tint }) {
  exportChoices(suit, shell, tint)
  const src = new Mesh()
  drawOperator(src, { suit, shell, tint, online:true, moving:false, x:0, z:0, heading:0 }, 0, true)
  const count = src.length / 10
  if (count > 9000 || count % 3) throw new RangeError('Unexpected operator mesh')
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3)
  const slots = new Uint8Array(count), indices = new Uint16Array(count)
  const keys = [], palette = {}, colors = new Map()
  for (let i=0; i<count; i++) {
    const offset = 10*i, data = src.data
    let rgb = 0
    for (let j=0; j<3; j++) {
      positions[3*i+j] = data[offset+j]
      normals[3*i+j] = data[offset+3+j]
      rgb = (rgb << 8) + Math.max(0, Math.min(255, Math.round(data[offset+6+j]*255)))
    }
    if (!colors.has(rgb)) {
      if (keys.length === 256) throw new RangeError('Too many colors')
      const hex = '#'+rgb.toString(16).padStart(6,'0')
      colors.set(rgb, keys.length)
      keys.push(hex)
      palette[hex] = hex
    }
    slots[i] = colors.get(rgb)
    indices[i] = i
  }
  return { palette, mesh:{ positions, normals, joints:new Uint8Array(count), slots, indices, keys } }
}
