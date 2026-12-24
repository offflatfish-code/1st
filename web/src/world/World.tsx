import { useEffect, useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Shape, SphereGeometry, SRGBColorSpace,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Door } from './Door'
import { Hall } from './Hall'
import { ArtworkWall } from '../gallery/ArtworkWall'
import { studioSlots } from './rooms'
import { rooms, type Footprint, type Room } from './rooms'

const cream = '#fff0d5', sand = '#e4b48e', brick = '#bf5a3b', wood = '#b27249'
const glass = '#638481', shadow = '#77503a', pale = '#f6d2a8'
const pi = Math.PI

// Assemble the fixed clay pieces once per room. The player, door hit area,
// signs and lights remain independent of this replaceable stand-in mesh.
function clayKit() {
  const pieces: BufferGeometry[] = []
  function add(piece: BufferGeometry, color: string, x: number, y: number, z: number) {
    const geo = piece.index ? piece.toNonIndexed() : piece
    geo.deleteAttribute('uv')
    geo.translate(x, y, z)
    const tint = new Color(color)
    const colors = new Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b)
    geo.setAttribute('color', colors)
    pieces.push(geo)
  }

  function box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    add(r ? new RoundedBoxGeometry(w, h, d, r > 0.08 ? 3 : 1, r) : new BoxGeometry(w,h,d),
      color, x,y,z)
  }

  function platform(color: string, width: number, depth: number, center: number, thickness: number,
    centerX = 0, radius = 0.41) {
    const r = radius, b = 0.09, w = width / 2 - b, d = depth / 2 - b
    const outline = new Shape()
    outline.moveTo(-w+r,-d)
    outline.lineTo(w-r,-d)
    outline.quadraticCurveTo(w,-d,w,-d+r)
    outline.lineTo(w,d-r)
    outline.quadraticCurveTo(w,d,w-r,d)
    outline.lineTo(-w+r,d)
    outline.quadraticCurveTo(-w,d,-w,d-r)
    outline.lineTo(-w,-d+r)
    outline.quadraticCurveTo(-w,-d,-w+r,-d)
    const slab = new ExtrudeGeometry(outline, {
      depth: thickness - 2*b, bevelSegments: 5, bevelSize: b, bevelThickness: b,
    })
    add(slab.rotateX(-pi/2),color,centerX,b-thickness,center)
  }

  function post(color: string, x: number, y: number, z: number, radius: number, h: number, bottom = radius) {
    add(new CylinderGeometry(radius, bottom, h, 20), color, x,y,z)
  }

  function oval(color: string, x: number, y: number, z: number, w: number, h: number, d: number,
    tilt = 0, turn = 0) {
    add(new SphereGeometry(1, 10, 7).scale(w,h,d).rotateZ(tilt).rotateY(turn), color, x,y,z)
  }

  function greenery(x: number, y: number, z: number, scale: number, variant = 0) {
    const leaves = ['#648457','#91a857','#afbc6c','#527965','#8ca173','#768f48']
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + variant
      const k = 1 - i * 0.05
      const radius = k * scale * 0.32
      oval(leaves[(i + variant) % leaves.length], x + Math.cos(a) * radius, y + (0.18 + 0.028*i) * scale,
        z - Math.sin(a) * radius, scale*0.153, scale*(0.42 + 0.03*(i%3)), scale*0.09, -1.22*k, a)
    }
  }

  function pot(x: number, y: number, z: number, size: number, variant: number) {
    const color = [brick,cream,'#c48254','#efa36e'][variant % 4]
    post(color, x, y+0.21*size, z, 0.31*size, 0.42*size, 0.23*size)
    post(color, x, y+0.4*size, z, 0.34*size, 0.09*size)
    post(shadow,x,y+0.445*size,z,0.29*size,0.015)
    greenery(x, y+0.45*size, z, size, variant)
  }

  function flowers(x: number) {
    box(wood,x,0.16,0.93,0.55,0.29,1.54,0.045)
    box(shadow,x,0.302,0.93,0.49,0.03,1.48,0.012)
    for (const side of [-1,1]) {
      box('#d3925e',x+side*0.26,0.29,0.93,0.06,0.065,1.52,0.015)
      for (const z of [0.24,1.62]) box('#d59866',x+side*0.257,0.175,z,0.071,0.32,0.09,0.012)
    }
    for (let i=0; i<5; i++) {
      const z = 0.37+i*0.28
      const dx = x + (i%2 ? 0.07 : -0.07)
      const y = [0.91,1.02,0.79,0.87,0.72][i]
      greenery(x,0.3,z,0.41,i)
      post('#6d8e50',dx,(0.31+y)/2,z,0.014,y-0.31)
      for (let j=0; j<7; j++) {
        const a = j*2*pi/7
        oval('#fff9de',dx+0.066*Math.sin(a),y+0.065*Math.cos(a),z-0.025*Math.cos(a),0.037,0.06,0.032,-a)
      }
      oval('#ffc042',dx,y,z+0.025,0.048,0.047,0.04)
    }
  }

  // The glazed entrance is recessed behind a rounded canopy.
  function entrance(x: number, z: number) {
    for (const s of [-1,1]) {
      box('#395d5c',x+s*0.355,0.865,z,0.72,1.73,0.11,0.026)
      box('#62807a',x+s*0.35,0.88,z+0.057,0.59,1.55,0.032,0.012)
      box('#d7a270',x+s*0.701,0.87,z+0.07,0.078,1.74,0.1,0.02)
      box('#e1c090',x+s*0.03,0.86,z+0.065,0.046,1.72,0.07,0.015)
      post('#ffcb6c',x+s*0.1,0.73,z+0.122,0.021,0.29)
    }
    box('#edc694',x,1.728,z+0.04,1.5,0.077,0.12,0.018)
  }

  // Cross section of the curved roof, extruded along the depth of the building.
  function arch(color: string, rx: number, ry: number, top: number, front: number, depth: number, band = 0) {
    const profile = new Shape()
    profile.moveTo(rx, 0)
    profile.absellipse(0,0,rx,ry,0,pi,false,0)
    if (band) {
      profile.lineTo(-rx+band, 0)
      profile.absellipse(0,0,rx-band,ry-band,pi,0,true,0)
    }
    profile.closePath()
    add(new ExtrudeGeometry(profile, {
      depth, curveSegments: 32, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.025, bevelThickness: 0.025,
    }),color,0,top,front-depth)
  }

  function windowBay(x: number, y: number, z: number, width: number, h: number) {
    box('#b57f5a',x,y,z,width+0.16,h+0.12,0.092,0.044)
    box(cream,x,y+0.018,z+0.012,width+0.13,h+0.13,0.14,0.065)
    box(glass,x,y,z+0.086,width-0.04,h-0.03,0.045,0.018)
    for (const i of [-1,0,1]) {
      box('#8eaaa0',x+i*width/3,y-0.07,z+0.108,width/3-0.04,h-0.21,0.012)
    }
    for (const s of [-1,1]) box(cream,x+s*width/6,y,z+0.13,0.043,h,0.055,0.012)
    box(cream,x,y-h/2-0.04,z+0.09,width+0.21,0.092,0.21,0.04)
  }

  function finish() {
    const combined = mergeGeometries(pieces)
    pieces.forEach(piece => piece.dispose())
    return combined
  }
  return { box, platform, entrance, post, pot, flowers, arch, windowBay, add, oval, finish }
}
export type ClayKit = ReturnType<typeof clayKit>

function buildRoom(room: Room) {
  const { box, platform, entrance, post, pot, flowers, arch, windowBay, oval, finish } = clayKit()
  if (room === 'campus') {
    platform('#f2e2ca',12.55,8.51,0.24,0.43)
    // Thin expansion joints in the courtyard and two steps in the paving colour.
    for (let i=-3; i<=3; i++) box('#e6d1b5', i*1.7,0.001,2.13,0.01,0.002,4.26)
    for (let i=1; i<=3; i++) box('#e6d1b5',0,0.001,1.16*i,12.25,0.002,0.012)

    box(sand,0,1.425,-1.87,5.26,2.85,3.68,0.115)
    arch('#efc399',2.59,1.41,2.8,0.012,3.75)
    arch('#af5137',2.8,1.59,2.82,0.17,4.0,0.17)
    for (let i=0; i<6; i++) arch('#d87c50',2.829,1.623,2.82,0.18-i*0.76,0.066,0.084)
    arch('#f7ce9f',2.72,1.527,2.82,0.2,0.065,0.115)
    box('#5f7b72',0,2.39,0.002,4.62,0.87,0.085,0.04)
    box('#e5b989',0,1.888,0.225,4.86,0.17,0.68,0.082)
    box(cream,0,1.957,0.246,4.92,0.11,0.69,0.05)
    box('#557674',0,0.89,-0.021,4.36,1.79,0.1)
    box('#405f5b',0,0.83,0.066,1.55,1.66,0.093,0.04)
    for (const s of [-1,1]) post('#ffdead',s*0.765,0.85,0.13,0.044,1.7)
    post('#ddb282',0,1.729,0.18,0.812,0.16)
    post('#fff0cb',0,1.79,0.18,0.828,0.074)
    for (const s of [-1,1]) {
      const x = 3.98*s
      for (const dx of [0.81,1.43,2.05]) box(pale,s*dx,0.885,0.08,0.065,1.765,0.072,0.024)
      box('#94a99a',s*1.135,0.823,0.038,0.557,1.58,0.04)
      box('#94a99a',s*1.745,0.823,0.038,0.534,1.58,0.04)
      box('#ffd9a9',s*2.31,1.4,0.046,0.24,2.8,0.29,0.088)
      box('#ffe7bd',s*2.602,1.416,0.051,0.184,2.832,0.245,0.074)
      box('#975637',s*2.3,1.173,0.231,0.195,0.394,0.116,0.052)
      box('#ffcf64',s*2.3,1.175,0.268,0.132,0.29,0.115,0.05)

      box('#dfa77b',x,1.32,-1.91,2.77,2.64,3.656,0.128)
      box('#edba85',x,0.168,-1.88,2.8,0.28,3.72,0.09)
      box('#ffe2b3',x,2.64,-1.933,2.93,0.179,3.89,0.085)
      windowBay(x,0.838,-0.087,2.02,0.719)
      windowBay(x,1.988,-0.087,2.02,0.719)
      for (const y of [0.83,1.987]) {
        box(cream,s*5.374,y,-1.87,0.11,0.88,2.6,0.048)
        box(glass,s*5.43,y,-1.87,0.035,0.718,2.44)
        for (const off of [-0.606,0,0.606]) box(cream,s*5.47,y,-1.87+off,0.028,0.74,0.049)
      }

      // Two stepped roof terraces, with the main arch left clear.
      box(sand,x,3.305,-2.551,2.51,1.235,2.29,0.118)
      box('#ffe5bf',x,3.925,-2.56,2.66,0.219,2.47,0.105)
      windowBay(x,3.29,-1.403,1.76,0.619)
      box(cream,x,3.125,-0.144,2.79,0.064,0.075,0.03)
      box(cream,s*5.33,3.125,-0.77,0.072,0.064,1.3,0.03)
      for (let i=0; i<5; i++) post(cream,s*(2.7+i*0.66),2.92,-0.15,0.026,0.41)
      post(cream,s*5.33,2.92,-0.77,0.026,0.41)
      pot(s*4.73,2.728,-0.83,0.615,2)
      pot(s*4.248,2.728,-0.654,0.39,1)
      pot(s*3.008,2.728,-0.69,0.355,0)
      pot(s*5.273,0,0.452,1.10,0)
      pot(s*4.66,0,0.652,0.585,1)
      pot(s*5.065,0,0.943,0.415,2)
      for (let i=0; i<5; i++) pot(s*5.786,0,-3+i*0.626,0.53+(i%2)*0.154,i)
      flowers(s*1.84)
    }
  } else {
    platform('#eed1a8',10.6,6.9,0.45,0.39)
    for (let i=-9; i<=9; i++) box('#d9b98b',i*0.532,0.001,0.46,0.012,0.002,6.73)
    box('#ffebcc',0,1.665,-2.782,10.51,3.33,0.333,0.094)
    box(wood,0,0.11,-2.578,10.172,0.22,0.068,0.021)
    box('#c4774f',0,3.32,-2.786,10.55,0.14,0.39,0.055)
    entrance(-3.85,-2.62)
    box(wood,-3.85,1.85,-2.573,1.78,0.13,0.2,0.058)
    for (const s of [-1,1]) {
      // Cut away the side walls so the figure stays visible at both back corners.
      box('#f6dcb6',s*5.107,0.21,0.536,0.254,0.42,6.49,0.08)
      box(sand,s*5.113,0.3,-1.412,0.246,0.6,2.514,0.095)
      pot(s*4.46,0,2.25,1.17,s+1)
    }
    const colors = ['#c55e42','#819a84','#d99135','#588688']
    for (const { center: [x] } of studioSlots) box('#b58e68',x,0.61,-2.536,0.298,0.106,0.062,0.022)
    for (const [x,z,w,d] of rooms.studio.obstacles.slice(0,2)) {
      box('#c68451',x,0.31,z,w-0.15,0.62,d-0.11,0.064)
      box('#ffe4b4',x,0.643,z,w,0.099,d,0.045)
    }
    pot(3.034,0.69,-1.527,0.534,0)
    box('#86957b',3.77,0.75,-1.53,0.548,0.095,0.42,0.022)
    box(cream,3.78,0.82,-1.525,0.493,0.082,0.39,0.022)
    for (let i=0; i<3; i++) {
      const x = (i-1)*0.87
      post('#fef4df',x,0.74,0.25,0.25,0.095)
      post(colors[i],x,0.921,0.25,0.1,0.315,0.164)
      oval(colors[i],x,0.931,0.25,0.188,0.149+i*0.024,0.193)
    }
  }
  return finish()
}

// Soft contacts on the two flat surfaces, computed once rather than sampling
// the shadow of every leaf each frame. Artwork and the moving figure stay separate.
function Contacts({ room, base = false }: {room: Room; base?: boolean}) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 768
    const ctx = canvas.getContext('2d')!
    ctx.scale(64,64)
    ctx.translate(8,6)
    const campus = room === 'campus'
    function shade([x,z,w,d]: Footprint, radius: number, alpha: number) {
      ctx.fillStyle = 'rgba(74,42,19,' + alpha + ')'
      ctx.filter = 'blur(' + radius + 'px)'
      ctx.beginPath()
      ctx.roundRect(x-w/2,z-d/2,w,d,Math.min(w,d,0.52)*0.33)
      ctx.fill()
    }
    if (base) {
      const slab: Footprint = campus ? [0,0.24,12.55,8.51] : [0,0.45,10.6,6.9]
      shade(slab,24,0.2)
      shade(slab,8,0.28)
    } else {
      const footprints: Footprint[] = campus
        ? [[0,-1.45,10.64,2.88], [0,0.12,1.56,0.38],
          ...[-1,1].flatMap<Footprint>(s => [[s*1.84,0.93,0.55,1.54],[s*5.02,0.54,1.21,0.83]])]
        : [[0,-2.74,10.14,0.32],[-5.05,0.49,0.29,6.32],[5.05,0.49,0.29,6.32],...rooms.studio.obstacles]
      for (const foot of footprints) {
        shade(foot,11,0.23)
        shade(foot,3,0.31)
      }
    }
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    return texture
  }, [room,base])
  useEffect(() => () => map.dispose(), [map])
  return <mesh rotation-x={-pi/2} position-y={base ? -0.445 : 0.0025}>
    <planeGeometry args={[16,12]}/>
    <meshBasicMaterial transparent map={map} depthWrite={false}/>
  </mesh>
}

function Sign({ campus }: { campus: boolean }) {
  const texture = useMemo(() => {
    const panel = document.createElement('canvas')
    panel.width = 1024
    panel.height = 190
    const ctx = panel.getContext('2d')!
    ctx.fillStyle = campus ? '#fff8df' : '#8e482d'
    if (campus) {
      ctx.font = '900 152px Arial'
      ctx.fillText('D&I', 36, 149, 273)
      ctx.font = 'bold 44px Arial'
      ctx.fillText('TONGJI UNIVERSITY', 345, 61)
      ctx.fillText('COLLEGE OF DESIGN', 345, 110)
      ctx.fillText('AND INNOVATION', 345, 159)
    } else {
      ctx.font = 'bold 112px Microsoft YaHei'
      ctx.textAlign = 'center'
      ctx.fillText('展 览 教 室', 512, 132)
    }
    const result = new CanvasTexture(panel)
    result.colorSpace = SRGBColorSpace
    result.anisotropy = 4
    return result
  }, [campus])
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh position={campus ? [0.06,2.414,0.058] : [-3.85,2.185,-2.581]}>
    <planeGeometry args={campus ? [3.013,0.567] : [2.008,0.372]} />
    <meshBasicMaterial transparent map={texture} depthWrite={false}/>
  </mesh>
}

function Collisions({ room }: {room: Room}) {
  const { bounds: [left, right, back, front], obstacles } = rooms[room]
  const walls: Footprint[] = [
    [left - 0.1, 0, 0.2, 12], [right + 0.1, 0, 0.2, 12],
    [0, back - 0.1, 15, 0.2], [0, front + 0.1, 15, 0.2],
  ]
  return <RigidBody type="fixed" colliders={false}>
    <CuboidCollider args={[7,0.125,5]} position={[0,-0.125,0]} />
    {[...walls, ...obstacles].map(([x,z,w,d],i) =>
      <CuboidCollider key={i} args={[w/2,0.6,d/2]} position={[x,0.6,z]}/>)}
  </RigidBody>
}

function FlatRoom({ room }: { room: Room }) {
  const geometry = useMemo(() => buildRoom(room), [room])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <>
    <Contacts base room={room} />
    <Contacts room={room} />
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.91}/>
    </mesh>
    <Sign campus={room === 'campus'} />
    {room === 'studio' && <ArtworkWall />}
    <Door room={room} />
    <Collisions room={room} />
  </>
}

export function World({ room }: { room: Room }) {
  return <>
    <hemisphereLight args={['#f0f6ff','#f4e7df',1.81]}/>
    <directionalLight position={[-5.7,9,4.1]} intensity={1.74} castShadow color="#fff6ef"
      shadow-mapSize={[2048,2048]} shadow-camera-left={-8} shadow-camera-right={8}
      shadow-camera-bottom={-7} shadow-camera-top={7} shadow-camera-near={0.1} shadow-camera-far={32}
      shadow-bias={-0.00012} shadow-normalBias={0.015} shadow-radius={5} />
    <directionalLight position={[6,4,-3]} color="#ffefe2" intensity={0.51} />
    {room === 'hall' ? <Hall createKit={clayKit}/> : <FlatRoom room={room}/>}
  </>
}
