'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/leads', label: 'Leads' },
  { href: '/contacts', label: 'Contacts' },
  { href: '/companies', label: 'Companies' },
  { href: '/deals', label: 'Deals' },
  { href: '/tasks', label: 'Tasks' },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-slate-900 text-slate-200">
      <div className="px-5 py-5">
        <p className="text-lg font-semibold text-white">AI-CRM</p>
        <p className="text-xs text-slate-400">Sales workspace</p>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {[...NAV, ...(user?.role === 'ADMIN' ? [{ href: '/users', label: 'Users' }] : [])].map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                active ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 px-5 py-4">
        <p className="truncate text-sm font-medium text-white">{user?.name}</p>
        <p className="truncate text-xs text-slate-400">{user?.role === 'ADMIN' ? 'Administrator' : 'Sales representative'}</p>
        <button onClick={logout} className="mt-3 text-xs font-medium text-slate-300 underline-offset-2 hover:underline">
          Sign out
        </button>
      </div>
    </aside>
  );
}
