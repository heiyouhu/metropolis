import * as T from 'three'
import { regions } from './regions'
import { hash, noise } from '@metro/simulation'
export function texture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}
export function landscape(seed: number) {
  // Periodic multi-octave noise, baked once per map. Sample at different
  // scales for rough stone, grass patches and overlapping cloud shadows.
  const grain = texture(512, (c) => {
    const data = c.createImageData(512, 512)
    function field(x: number, z: number, n: number) {
      const u = (x * n) / 512,
        v = (z * n) / 512
      const a = Math.floor(u),
        b = Math.floor(v)
      const f = (t: number) => t * t * (3 - 2 * t)
      const r = f(u - a),
        s = f(v - b)
      const h = (x: number, y: number) => hash(x % n, y % n, n + seed)
      return (
        (1 - s) * ((1 - r) * h(a, b) + r * h(a + 1, b)) +
        s * ((1 - r) * h(a, b + 1) + r * h(a + 1, b + 1))
      )
    }
    for (let z = 0, i = 0; z < 512; z++)
      for (let x = 0; x < 512; x++, i += 4) {
        const macro = field(x, z, 6) * 0.54 + field(x, z, 12) * 0.28 + field(x, z, 24) * 0.18
        const stone = field(x, z, 28) * 0.57 + field(x, z, 64) * 0.28 + field(x, z, 112) * 0.15
        data.data.set(
          [
            255 * macro,
            255 * stone,
            255 * (hash(x, z, seed) * 0.73 + noise(x / 4, z / 4, seed) * 0.27),
            255,
          ],
          i,
        )
      }
    c.putImageData(data, 0, 0)
  })
  grain.colorSpace = T.NoColorSpace
  const time = { value: 0 },
    dusk = { value: 0 }
  const earth = new T.MeshLambertMaterial({ vertexColors: true, map: grain })
  earth.onBeforeCompile = (s) => {
    s.uniforms.wind = time
    s.vertexShader =
      'attribute vec2 aGround;\nvarying vec3 terrainPoint;\nvarying vec2 terrainGround;\nvarying float terrainSlope;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    terrainPoint=position;
    terrainGround=aGround;
    terrainSlope=1.-abs(normalize(objectNormal).y);`,
      )
    s.fragmentShader =
      'varying vec3 terrainPoint; varying vec2 terrainGround; varying float terrainSlope; uniform float wind;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
     vec2 p=terrainPoint.xz;
     vec3 grain=texture2D(map,vMapUv*.77).rgb;
     vec3 meadow=texture2D(map,p/34.+grain.g*.004).rgb;
     float cloud=texture2D(map,p/132.+wind*vec2(.00021,-.00014)).r;
     float slope=1.-abs(normalize(cross(dFdx(terrainPoint),dFdy(terrainPoint))).y);
     // LOD skirts are shaded as extensions of the surface they hang from:
     // same height, slope and sky lighting as the patch boundary. Without this,
     // the slope derivative reads the vertical skirt as a rock cliff and MSAA
     // edge samples show a dark seam along every shared patch border.
     float skirt=terrainGround.y;
     float gy=mix(terrainPoint.y,terrainGround.x,skirt);
     float gslope=mix(slope,terrainSlope,skirt);
     float rock=smoothstep(.10,.58,gslope+gy*.036+meadow.g*.22-.11);
     float strata=sin(gy*29.+p.x*.74+grain.r*5.);
     vec3 limestone=mix(vec3(.094,.093,.081),vec3(.48,.42,.33),grain.g*.82+.09*strata+.12);
     vec3 field=diffuseColor.rgb*mix(vec3(.56,.73,.60),vec3(1.36,1.12,.79),meadow.r);
     field*=.78+grain.r*.20+grain.b*.21+meadow.g*.065;
     float moss=smoothstep(.48,.74,meadow.r+.17*grain.g-.06*gslope);
     float cracks=smoothstep(.84,.99,sin(gy*17.+meadow.g*15.+grain.r*2.6));
     limestone*=mix(vec3(1.05,.96,.91),vec3(.55,.68,.45),moss)*(.99-.23*cracks);
     field*=mix(vec3(.86,.92,.86),vec3(1.14,1.06,1.),smoothstep(.32,.66,grain.r+meadow.b*.08));
     diffuseColor.rgb=mix(field,limestone,rock)*mix(.77,1.06,smoothstep(.24,.67,cloud));
     diffuseColor.rgb*=mix(.78,1.,smoothstep(-.18,.0,gy));
    `,
      )
  }
  const haze = { value: 1 },
    light = { value: 1 }
  const water = new T.ShaderMaterial({
    uniforms: { time, light, haze, dusk },
    vertexShader: `attribute float depth; varying float d; varying vec3 wp;
 void main(){ d=depth; wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    fragmentShader: `uniform float time,light,haze,dusk; varying float d; varying vec3 wp;
 float rnd(vec2 p){vec3 h=fract(vec3(p.xyx)*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);}
 void main(){
 vec2 uv=wp.xz;vec3 ray=normalize(cameraPosition-wp);
 vec2 w=uv*vec2(4.,13.)+time*vec2(.32,1.25);
 float a=n(w+n(uv*2.-time*.26)*2.)*.55+n(w*2.23-time*2.)*.32+n(w*4.6)*.13;
 float f=pow(1.-abs(ray.y),2.);
 vec3 col=mix(vec3(.037,.37,.32),vec3(.009,.146,.198),smoothstep(-.6,3.8,d+n(uv)*.4));
 col=mix(col,vec3(.013,.078,.127),smoothstep(2.,12.,d));
 col+=vec3(.58,.7,.84)*f*.65+vec3(.19,.35,.39)*(a-.51)*.49;
 vec2 ripple=vec2(a-.5,n(w*.52+time*.3)-.5);
 vec3 surf=normalize(vec3(.19*ripple.x,1.,.32*ripple.y));
 vec3 refl=reflect(-ray,surf);
 float glint=pow(max(0.,dot(refl,normalize(vec3(-.74,mix(.68,.26,dusk),.44)))),128.);
 col+=mix(vec3(.95,.98,1.),vec3(1.,.51,.18),dusk)*glint*.83;
 float shallow=(1.-smoothstep(.0,1.8,d))*smoothstep(-.4,.5,d);
 col+=vec3(.13,.22,.14)*shallow*pow(1.-abs(sin(uv.x*6.+uv.y*9.+a*4.+time*.55)),4.);
 float glare=pow(max(0.,dot(ray,normalize(vec3(.65,.49,.55)))),8.);
 col+=vec3(.86,.92,1.)*smoothstep(.66,.89,a)*(.16+glare*1.75)*clamp(40./distance(cameraPosition,wp),.12,1.);
 col+=vec3(.62,.8,.78)*(1.-smoothstep(.0,.15,abs(d+.25+.058*sin(time+uv.y*5.)+a*.14)))*a;
 float shoreBand=1.-smoothstep(-.15,.85,d);
 float crest=sin(d*29.-time*2.2+a*3.+n(uv*2.)*1.8);
 col+=vec3(.38,.54,.5)*smoothstep(.6,1.,crest)*shoreBand*max(.0,a-.17);
 col=mix(col,vec3(.65,.81,.94),smoothstep(45.,190.,distance(cameraPosition,wp)*haze));
 float path=pow(max(0.,dot(normalize(ray.xz+vec2(.0001)),normalize(vec2(.84,-.5)))),18.);
 col=mix(col,col*vec3(.67,.68,.82)+vec3(.99,.44,.16)*(.15+path*1.7)*smoothstep(.35,.84,a+f*.17),dusk);
 gl_FragColor=vec4(col*light,1.);
 #include <colorspace_fragment>
 }`,
  })
  return { ...regions(seed, earth, water), time, light, haze, dusk }
}