import { NavLink } from 'react-router-dom'

const links = [
  { to: '/',              label: 'Dashboard' },
  { to: '/trades',        label: 'Trades' },
  { to: '/import',        label: '↑ Import' },
  { to: '/journal',       label: 'Journal' },
  { to: '/capital-plan',  label: 'Capital Plan' },
  { to: '/stats',         label: 'Stats' },
  { to: '/monthly',       label: 'Monthly' },
  { to: '/settings',      label: 'Settings' },
]

export function Sidebar() {
  return (
    <aside className="w-52 shrink-0 border-r border-gray-200 bg-white flex flex-col">
      <div className="px-5 py-4 border-b border-gray-200">
        <span className="font-semibold text-gray-900 text-sm tracking-wide">Trade Journal</span>
      </div>
      <nav className="flex-1 py-3 px-2 space-y-0.5">
        {links.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `block px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
