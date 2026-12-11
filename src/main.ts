import './styles.css'
import { registerSW } from 'virtual:pwa-register'

registerSW({ immediate: true })

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('#app missing')
app.innerHTML = '<main><h1>Sudoku</h1><p>Coming soon.</p></main>'
