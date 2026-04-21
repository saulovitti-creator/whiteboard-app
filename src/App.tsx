import { useStore } from './store/useStore'
import Canvas from './components/Canvas'
import Toolbar from './components/Toolbar'
import PropertiesPanel from './components/PropertiesPanel'

function App() {
  const theme = useStore((s) => s.theme);
  return (
    <div className={`w-full h-screen overflow-hidden relative select-none ${theme === 'dark' ? 'dark-theme' : 'light-theme'}`}>
      <Canvas />
      <Toolbar />
      <PropertiesPanel />
    </div>
  )
}

export default App
