import { Component, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { World } from './world/World'
import { useVisit } from './world/visit'
import { Player } from './player/Player'
import { FollowCamera } from './player/FollowCamera'
import { Controls } from './ui/Controls'
import { ArtworkViewer } from './gallery/ArtworkViewer'
import { observeSocial, useSocial } from './social/socialStore'
import { loadLocalWorks, observeLocalWorks, releaseWork } from './gallery/localWorks'

function Unavailable() {
  return <section className="fallback">
    <h1>暂时无法打开三维展墙</h1>
    <p>请检查浏览器是否支持 WebGL 2，并启用硬件加速。</p>
    <button onClick={() => location.reload()}>重新加载</button>
  </section>
}

class LoadingBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Unavailable /> : this.props.children }
}

export function App() {
  const room = useVisit(s => s.room)
  const viewing = useVisit(s => s.viewing)
  const playing = useVisit(s => !!s.hanging)
  const inbox = useSocial(s => s.inbox)
  const [loading, setLoading] = useState(true)
  const [warning, setWarning] = useState('')
  useEffect(observeSocial, [])
  useEffect(() => {
    // Resolve the catalogue before the first visit can record the wrong set of works.
    let version = 0
    let deferred = false
    // Keep the current artwork URL alive until the reader or film has released it.
    const usingPrint = () => {
      const { viewing, hanging } = useVisit.getState()
      return !!(viewing || hanging)
    }
    async function refresh() {
      const token = ++version
      if (usingPrint()) { deferred = true; return }
      deferred = false
      const { local, error } = await loadLocalWorks()
      if (token !== version || usingPrint()) {
        Object.values(local).forEach(releaseWork)
        if (token === version) deferred = true
        return
      }
      const current = useVisit.getState()
      if (!error || !Object.keys(current.catalogue.local).length) current.restoreLocal(local)
      else Object.values(local).forEach(releaseWork)
      setWarning(error)
      setLoading(false)
    }
    const stop = observeLocalWorks(refresh)
    const unsubscribe = useVisit.subscribe(() => {
      if (deferred && !usingPrint()) void refresh()
    })
    void refresh()
    return () => {
      version++
      stop?.()
      unsubscribe()
      Object.values(useVisit.getState().catalogue.local).forEach(releaseWork)
    }
  }, [])
  if (loading) return <main><div role="status" className="loading">正在布置展厅…</div></main>
  return <main>
    <LoadingBoundary>
      <Suspense fallback={<div role="status" className="loading">正在布置展厅…</div>}>
        <Canvas frameloop={playing ? 'never' : 'always'} orthographic flat shadows="percentage" dpr={[1, 1.6]}
          camera={{ position: [5, 9, 16], near: 0.1, far: 80, zoom: 90 }}
          gl={{ antialias: true, alpha: true }}
          fallback={<Unavailable />}>
          <Physics paused={inbox} timeStep={1 / 60} interpolate={false} colliders={false} gravity={[0, 0, 0]}>
            <group key={room}>
              <World room={room} />
              <Player />
              <FollowCamera />
            </group>
          </Physics>
        </Canvas>
        {viewing ? <ArtworkViewer key={viewing.work.id} viewing={viewing} /> : <Controls />}
        {warning && room === 'campus' && <div className="wall-notice" role="status">{warning}</div>}
      </Suspense>
    </LoadingBoundary>
  </main>
}
