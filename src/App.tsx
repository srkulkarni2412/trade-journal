import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { Dashboard } from './pages/Dashboard'
import { Trades } from './pages/Trades'
import { Journal } from './pages/Journal'
import { CapitalPlan } from './pages/CapitalPlan'
import { Stats } from './pages/Stats'
import { Monthly } from './pages/Monthly'
import { Settings } from './pages/Settings'
import { Import } from './pages/Import'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="trades" element={<Trades />} />
          <Route path="import" element={<Import />} />
          <Route path="journal" element={<Journal />} />
          <Route path="capital-plan" element={<CapitalPlan />} />
          <Route path="stats" element={<Stats />} />
          <Route path="monthly" element={<Monthly />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
