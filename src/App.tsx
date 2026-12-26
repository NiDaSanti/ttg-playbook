import { plays } from './data/plays'
import { PlayViewer } from './pages/PlayViewer/PlayViewer'

function App() {
  return (
    <main>
      <h1>T.T.G</h1>
      <PlayViewer play={plays[0]} />
    </main>
  )
}

export default App
