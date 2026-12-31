import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hash } from '@metro/simulation'
import { texture } from './land'

export const crown = mergeGeometries(
  [0, Math.PI / 3, -Math.PI / 3].map((angle) => new T.PlaneGeometry(1.18, 1).rotateY(angle)),
)
export function leaves(pine: boolean, focus: { value: T.Vector2 }) {
  const map = texture(256, (c) => {
    c.lineCap = 'round'
    c.strokeStyle = '#574733'
    c.beginPath()
    c.moveTo(128, 256)
    c.lineTo(128, pine ? 15 : 100)
    c.lineWidth = 9
    c.stroke()
    for (let j = 0; j < 72; j++) {
      const t = hash(j, 8),
        a = hash(j, 71) * Math.PI * 2
      const x = pine ? 128 + (hash(j, 19) - 0.5) * 185 * t : 128 + 85 * Math.cos(a) * Math.sqrt(t)
      const y = pine ? 15 + 198 * t : 119 + 87 * Math.sin(a) * Math.sqrt(t)
      c.beginPath()
      c.moveTo(128, Math.min(226, y + 56))
      c.lineTo(x, y)
      c.lineWidth = 3
      c.stroke()
    }
    for (let i = 0; i < 116; i++) {
      const j = i % 72,
        t = hash(j, 8),
        a = hash(j, 71) * Math.PI * 2
      const x = pine ? 128 + (hash(j, 19) - 0.5) * 185 * t : 128 + 85 * Math.cos(a) * Math.sqrt(t)
      const y = pine ? 15 + 198 * t : 119 + 87 * Math.sin(a) * Math.sqrt(t)
      for (let k = 0; k < 125; k++) {
        const u = hash(i, k, 16) - 0.5,
          v = hash(i, k, 2) - 0.5
        if (u * u + v * v > 0.25) continue
        const lum = Math.round(122 + (1 - y / 256) * 86 + hash(i, k, 77) * 53 - v * 95)
        c.fillStyle = 'rgb(' + lum + ',' + lum + ',' + Math.round(lum * 0.95) + ')'
        c.beginPath()
        c.ellipse(
          x + u * (pine ? 45 * t + 17 : 50),
          y + v * 48,
          1.7 + hash(k, i) * 3.9,
          pine ? 6 : 3.7,
          u * 3,
          0,
          Math.PI * 2,
        )
        c.fill()
      }
    }
  })
  const m = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.32,
    alphaToCoverage: true,
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.focus = focus
    s.vertexShader =
      'uniform vec2 focus;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    float visibility=1.-smoothstep(18.,31.,length(instanceMatrix[3].xz-focus));
    transformed*=visibility;`,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.74));',
    )
  }
  return m
}
