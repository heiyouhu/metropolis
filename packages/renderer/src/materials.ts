import * as T from 'three'
import { SIDE, hash } from '@metro/simulation'
import { leaves } from './foliage'
import { texture } from './land'
function facade(
  glass: boolean,
  night: { value: number },
  dusk: { value: number },
  heights: T.DataTexture,
) {
  const map = texture(512, (c) => {
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 8; y++) {
        const u = x * 64,
          v = y * 64,
          r = hash(x, y, 11)
        c.fillStyle = glass ? '#b7c7cb' : '#fffdf7'
        c.fillRect(u, v, 64, 64)
        c.fillStyle = glass ? '#567483' : '#9c9c96'
        c.fillRect(u + 2, v + 4, 60, glass ? 59 : 3)
        const a = glass ? 3 : 10,
          b = glass ? 7 : 14
        c.fillStyle = glass ? '#335169' : '#444e57'
        c.fillRect(u + a, v + b, 64 - a * 2, glass ? 51 : 39)
        const grad = c.createLinearGradient(u, v, u + 18, v + 44)
        grad.addColorStop(0, r < 0.26 ? '#536571' : '#accbd5')
        grad.addColorStop(1, r < 0.33 ? '#314359' : '#456681')
        c.fillStyle = grad
        c.fillRect(u + a + 3, v + b + 5, 59 - a * 2, glass ? 42 : 32)
        c.fillStyle = '#c4d5dc'
        c.fillRect(u + 34, v + b, 2, glass ? 50 : 38)
        if (r > 0.68) {
          c.fillStyle = '#e2ddceaf'
          c.fillRect(u + a + 3, v + b + 5, 59 - a * 2, r * 22)
        }
        if (!glass) {
          c.fillStyle = '#998a773d'
          c.fillRect(u, v, 64, 1)
          c.fillRect(u, v, 1, 64)
          for (let j = 0; j < 48; j++) {
            c.fillStyle = j % 2 ? '#84705b25' : '#fbf6e534'
            c.fillRect(u + hash(x * 8 + y, j, 32) * 64, v + hash(x * 8 + y, j, 33) * 64, 1.4, 1.4)
          }
          c.fillStyle = '#cfcbc3'
          c.fillRect(u + 8, v + 54, 48, 4)
        }
      }
  })
  const mat = new T.MeshLambertMaterial({ map })
  mat.customProgramCacheKey = () => (glass ? 'curtain' : 'stone')
  mat.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.uniforms.dusk = dusk
    s.uniforms.heightField = { value: heights }
    s.vertexShader =
      'varying vec3 facadePos;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
   facadePos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   vec3 sz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vMapUv=uv*max(vec2(1.),floor(vec2(abs(normal.x)>.5?sz.z:sz.x,sz.y)*vec2(11.,9.)+.5))/8.;
  `,
      )
    s.fragmentShader =
      'varying vec3 facadePos; uniform float night,dusk;uniform sampler2D heightField;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
   vec2 tile=vMapUv*8.;
   vec2 f=fract(tile);
   float on=step(.53,fract(sin(dot(floor(tile)+floor(facadePos.xz+.5)*3.,vec2(49.19,15.7)))*1536.43));
   float windowMask=step(.09,f.x)*step(f.x,.94)*step(.14,f.y)*step(f.y,.82);
   totalEmissiveRadiance+=night*on*mix(vec3(1.,.52,.18),vec3(.46,.63,.8),step(.81,fract(sin(dot(floor(tile),vec2(32.7,7.85)))*175.2)))*windowMask*.82;
   vec3 viewDir=normalize(cameraPosition-facadePos);
   vec3 wallNormal=normalize(normal*mat3(viewMatrix));
   // Recessed window reveals and view-dependent blinds behind the facade.
   vec3 along=vec3(wallNormal.z,0.,-wallNormal.x);
   vec2 interior=f+vec2(dot(along,viewDir),viewDir.y)*.115;
   float reveal=smoothstep(.08,.19,min(interior.x,1.-interior.x))*smoothstep(.12,.27,min(interior.y,1.-interior.y));
   float blind=step(.66,fract(sin(dot(floor(tile),vec2(17.1,37.6)))*673.81))*step(.54,interior.y);
   float nearWall=1.-smoothstep(5.,18.,length(cameraPosition-facadePos));
   diffuseColor.rgb*=1.-windowMask*nearWall*(.42*(1.-reveal)+blind*(.18+.16*cos(interior.y*67.)));
   totalEmissiveRadiance*=1.-windowMask*nearWall*(1.-reveal)*.75;
   vec3 ray=reflect(-viewDir,wallNormal);
   float grazing=pow(1.-clamp(dot(wallNormal,viewDir),0.,1.),3.);
   float skyVisibility=smoothstep(-1.1,.65,ray.y+.25*facadePos.y);
   // Short height-field trace for facade reflections. It follows new construction
   // without rendering six extra environment views per block.
   float shade=0.;
   vec3 origin=facadePos+wallNormal*.17;
   for(int i=1;i<=6;i++){
     float dist=float(i)*.46;
     vec3 point=origin+ray*dist;
     vec2 cell=floor(point.xz+.5);
     float roof=texture2D(heightField,cell/float(${SIDE})+.5).r*8.;
     vec2 delta=abs(point.xz-cell);
     float width=max(delta.x,delta.y);
     float hit=(1.-smoothstep(.26,.39,width))*smoothstep(-.04,.05,roof-point.y)*step(.05,point.y);
     shade=max(shade,hit*(1.-dist*.135));
   }
   float occlusion=1.-shade*.81;
   vec3 reflected=mix(vec3(.053,.085,.102),vec3(.39,.59,.75),skyVisibility)*occlusion;
      vec3 tint=vec3(.83,.94,1.)+vec3(.11,.07,.02)*sin(dot(floor(facadePos.xz+.5),vec2(1.93,4.57)));
   reflected*=tint;
   reflected=mix(reflected,vec3(.20,.23,.205)*(1.-shade*.62),smoothstep(.0,.55,-ray.y)*.38);
   reflected*=.91+.095*sin(7.*facadePos.y+floor(tile.x)*.14+ray.x*8.);
   // Floor-by-floor reflected sky and lit room partitions at close range.
   float room=fract(sin(dot(floor(tile)+floor(facadePos.xz+.5),vec2(8.13,7.71)))*461.2);
   float mullion=smoothstep(.012,.037,abs(interior.x-.46));
   float slab=1.-smoothstep(.0,.064,abs(interior.y-.23));
   totalEmissiveRadiance*=1.-nearWall*night*windowMask*(.44*slab+.39*(1.-mullion));
   diffuseColor.rgb*=1.-nearWall*windowMask*(.16*room+.34*slab);
   float cloud=sin(13.*ray.y+sin(ray.z*11.)+ray.x*2.)*.5+.5;
   reflected=mix(reflected,vec3(.94,.48,.23)*(.52+.35*cloud)*occlusion,dusk*smoothstep(-.85,.1,ray.y));
   reflected*=.86+.14*room+.17*cloud;
   // Broken specular streaks follow individual panes. A second, recessed
   // plane adds curtain folds, desks and warm ceiling lights at street scale.
   float pane=fract(83.317*room);
   float curtain=(.5+.5*sin(interior.x*101.))*step(.67,pane)*step(interior.x,.39);
   float sill=(1.-smoothstep(.0,.045,abs(interior.y-.31)))*step(.3,room);
   float ceiling=(1.-smoothstep(.01,.06,abs(interior.y-.73)))*step(.28,interior.x)*step(interior.x,.74);
   float inside=windowMask*nearWall*reveal;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.298,.234),inside*curtain*.46);
   diffuseColor.rgb*=1.-inside*sill*.44;
   totalEmissiveRadiance+=vec3(1.,.78,.54)*ceiling*inside*on*(.06+.81*night);
   reflected*=.86+.20*pane+.07*sin(ray.z*35.+ray.y*12.+pane);
   float sunGlint=pow(max(0.,dot(ray,normalize(vec3(-.69,-.39,.58)))),78.);
   totalEmissiveRadiance+=(1.-night*.94)*windowMask*(reflected*(.33+grazing*.61)+vec3(.87,.71,.49)*sunGlint)*${glass ? '1.' : '0.26'};
   diffuseColor.rgb*=mix(.74,1.,smoothstep(.0,.76,facadePos.y));
  `,
      )
  }
  return mat
}
export function roadTexture(mask: number) {
  return texture(256, (c) => {
    c.fillStyle = '#c0bdb3'
    c.fillRect(0, 0, 256, 256)
    const arms = (fn: () => void) => {
      for (let i = 0; i < 4; i++)
        if (mask & (1 << i)) {
          c.save()
          c.translate(128, 128)
          c.rotate((i * Math.PI) / 2)
          fn()
          c.restore()
        }
    }
    c.strokeStyle = '#a19f98'
    c.lineWidth = 0.65
    for (let k = 0; k < 256; k += 12) {
      c.beginPath()
      c.moveTo(k, 0)
      c.lineTo(k, 256)
      c.moveTo(0, k)
      c.lineTo(256, k)
      c.stroke()
    }
    c.fillStyle = '#41454a'
    c.fillRect(42, 42, 172, 172)
    arms(() => c.fillRect(0, -86, 130, 172))
    c.fillStyle = '#2a2d33'
    for (let i = 0; i < 3000; i++) {
      c.globalAlpha = 0.09
      c.fillRect(hash(i, 11) * 256, hash(i, 18) * 256, 2, 2)
    }
    c.globalAlpha = 1
    const bend = [3, 6, 12, 9].indexOf(mask)
    if (bend >= 0) {
      c.save()
      c.translate(128, 128)
      c.rotate((bend * Math.PI) / 2)
      c.translate(128, 128)
      function arc(radius: number, width: number, color: string) {
        c.strokeStyle = color
        c.lineWidth = width
        c.beginPath()
        c.arc(0, 0, radius, Math.PI, Math.PI * 1.5)
        c.stroke()
      }
      c.fillStyle = '#bfbbb2'
      c.fillRect(-256, -256, 256, 256)
      arc(128, 180, '#aaa69e')
      arc(128, 171, '#41454a')
      arc(126, 1.9, '#e6c077')
      arc(130, 1.9, '#e6c077')
      for (const sign of [-1, 1]) {
        arc(128 + sign * 78, 2, '#f9f5e3')
        c.setLineDash([14, 12])
        arc(128 + sign * 39, 2, '#eeeae3')
        c.setLineDash([])
      }
      c.restore()
      return
    }
    const straight = mask === 5 || mask === 10
    arms(() => {
      const start = straight ? 0 : 84
      if (straight)
        for (const v of [-69, -49, -28, -11, 11, 28, 49, 69]) {
          c.fillStyle = '#1d202726'
          c.fillRect(0, v - 4, 128, 8)
        }
      else {
        c.fillStyle = '#eeeae1'
        c.fillRect(110, -77, 4, 73)
      }
      c.fillStyle = '#e6c077'
      c.fillRect(start, -3, 129 - start, 2)
      c.fillRect(start, 2, 129 - start, 2)
      for (const sign of [-1, 1]) {
        c.fillStyle = '#efede2'
        c.fillRect(start, sign * 78, 129 - start, 2)
        for (let i = start; i < 128; i += 32) c.fillRect(i, sign * 39, 15, 2)
        if (!straight) for (let i = 9; i < 79; i += 12) c.fillRect(87, sign * i, 16, 6)
      }
    })
    for (let i = 0; i < 4; i++)
      if (!(mask & (1 << i))) {
        c.save()
        c.translate(128, 128)
        c.rotate((i * Math.PI) / 2)
        c.fillStyle = '#929697'
        c.fillRect(85, -86, 4, 172)
        c.fillStyle = '#f7f0dd'
        c.fillRect(78, -78, 2, 156)
        c.restore()
      }
  })
}
export function materials() {
  const dusk = { value: 0 },
    night = { value: 0 },
    focus = { value: new T.Vector2() }
  // Pack connectivity masks into a single atlas so a chunk submits just one road draw.
  const atlas = texture(1024, (c) => {
    for (let mask = 0; mask < 16; mask++) {
      const tile = roadTexture(mask)
      c.drawImage(tile.image as HTMLCanvasElement, (mask % 4) * 256, (3 - Math.floor(mask / 4)) * 256)
      tile.dispose()
    }
  })
  const wetness = { value: 0 }
  const road = new T.MeshLambertMaterial({ map: atlas })
  road.onBeforeCompile = (s) => {
    s.uniforms.wetness = wetness
    s.fragmentShader =
      'uniform float wetness;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      vec3 gaze=normalize(vViewPosition);
      float sheen=pow(1.-max(0.,dot(gaze,normal)),3.);
      diffuseColor.rgb*=1.-wetness*.37;
      totalEmissiveRadiance+=wetness*vec3(.31,.41,.49)*(.024+sheen*.52);
    `,
      )
    s.vertexShader = s.vertexShader
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
     vMapUv=(instanceColor.xy+mix(vec2(.004),vec2(.996),uv))*.25;`,
      )
      .replace('#include <color_vertex>', 'vColor=vec4(vec3(instanceColor.z),1.);')
  }
  const solid = new T.MeshLambertMaterial(),
    heights = new T.DataTexture(new Uint8Array(SIDE * SIDE), SIDE, SIDE, T.RedFormat),
    wall = facade(false, night, dusk, heights),
    glass = facade(true, night, dusk, heights)
  const glow = new T.MeshBasicMaterial()
  const ao = new T.MeshBasicMaterial({
    map: texture(64, (c) => {
      const g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
      g.addColorStop(0, '#18251dc0')
      g.addColorStop(0.65, '#20201f60')
      g.addColorStop(1, '#20201f00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
    transparent: true,
    depthWrite: false,
  })
  const pool = new T.MeshBasicMaterial({
    map: texture(64, (c) => {
      const g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
      g.addColorStop(0, '#ffdfac')
      g.addColorStop(1, '#ffc56a00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  return {
    solid,
    heights,
    wetness,
    road,
    wall,
    glass,
    night,
    dusk,
    glow,
    ao,
    pool,
    focus,
    pine: leaves(true, focus),
    leaf: leaves(false, focus),
  }
}
