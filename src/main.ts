import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { mountApp } from './app'
import { createWorkerGenerator } from './game/generate'

registerSW({ immediate: true })

const root = document.querySelector<HTMLDivElement>('#app')
if (!root) throw new Error('#app missing')
mountApp(root, { generate: createWorkerGenerator() })
