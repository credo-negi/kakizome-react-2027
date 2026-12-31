import { createRoot } from 'react-dom/client'
import { ThemeProvider } from 'often-material-react'

// 配色の決め方は docs/PLAN.md。variant を省くと primary が青になる
const SEED = { seedColor: '#9F353A', variant: 'content' }

createRoot(document.getElementById('root')).render(
  ['light', 'dark'].map((scheme) => (
    <ThemeProvider key={scheme} colorScheme={scheme} {...SEED}>
      <i />
    </ThemeProvider>
  )),
)
