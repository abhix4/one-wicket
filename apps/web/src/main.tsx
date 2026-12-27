import '@fontsource-variable/outfit'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense } from 'react'
import { LazyMotion, domAnimation } from 'motion/react'
import App from './App'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.DEV && location.pathname === '/material-proof') {
  const Proof = lazy(() => import('./scenes/Proof'))
  document.body.style.background = 'none'
  document.fonts.load('830 100px "Outfit Variable"').then(() =>
    root.render(
      <Suspense>
        <Proof />
      </Suspense>,
    ),
  )
} else
  root.render(
    <LazyMotion features={domAnimation} strict>
      <App />
    </LazyMotion>,
  )
