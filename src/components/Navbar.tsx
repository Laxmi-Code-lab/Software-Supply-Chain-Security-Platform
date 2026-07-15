import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Shield, ChevronDown, User, LogOut, Settings as SettingsIcon, Loader2, ShieldAlert, AlertTriangle, Info } from 'lucide-react';
import { api } from '../hooks/useApi';

interface NavbarProps {
  onMenuToggle: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ onMenuToggle }) => {
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // Dynamic user details
  const userString = localStorage.getItem('user');
  const user = userString ? JSON.parse(userString) : { name: 'John Doe', email: 'john.doe@company.com' };
  const initials = user.name ? user.name.split(' ').map((n: string) => n[0]).join('').toUpperCase() : 'JD';

  // ── Notifications from API ─────────────────────────────────────────────────
  type Severity = 'info' | 'warning' | 'critical';
  interface Notification { title: string; message: string; timestamp: string; severity: Severity; }

  const [notifications,    setNotifications]    = useState<Notification[]>([]);
  const [notifLoading,     setNotifLoading]     = useState(false);
  const [notifError,       setNotifError]       = useState('');

  // Fetch when the dropdown is first opened
  useEffect(() => {
    if (!showNotifications) return;
    setNotifLoading(true);
    setNotifError('');
    api.get<{ success: boolean; notifications: Notification[] }>('/api/notifications')
      .then(res => setNotifications(res.notifications ?? []))
      .catch(e  => setNotifError(e.message ?? 'Failed to load notifications.'))
      .finally(() => setNotifLoading(false));
  }, [showNotifications]);

  const SEVERITY_DOT: Record<Severity, string> = {
    critical: 'bg-rose-500',
    warning:  'bg-amber-400',
    info:     'bg-indigo-500',
  };

  const SEVERITY_ICON: Record<Severity, React.ReactNode> = {
    critical: <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />,
    warning:  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />,
    info:     <Info className="h-3.5 w-3.5 text-indigo-400" />,
  };

  function relativeTime(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60_000);
    if (m < 1)   return 'just now';
    if (m < 60)  return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24)  return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  return (
    <header className="sticky top-0 z-40 w-full glass border-b border-slate-800/80 px-4 py-3 flex items-center justify-between">
      {/* Left side: Mobile Menu Button & Brand Logo */}
      <div className="flex items-center gap-3">
        {/* Toggle Sidebar Button for Mobile */}
        <button 
          onClick={onMenuToggle}
          className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900/60 border border-slate-800/60 focus:outline-none"
          aria-label="Toggle navigation menu"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        {/* Brand Logo */}
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-600/30 flex items-center justify-center">
            <Shield className="h-5 w-5" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
            VulnSight
          </span>
        </div>
      </div>

      {/* Middle: Search Input (Responsive layout - hides on small screens) */}
      <div className="hidden md:flex items-center relative w-80">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input 
          type="text" 
          placeholder="Search CVEs, projects, or reports..." 
          className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-900/60 border border-slate-800/80 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/80 transition-colors focus:ring-1 focus:ring-indigo-500/30"
        />
      </div>

      {/* Right side: Action Items */}
      <div className="flex items-center gap-3">
        {/* Search Toggle for Mobile */}
        <button className="md:hidden p-2 text-slate-400 hover:text-white hover:bg-slate-900/60 rounded-xl transition-all">
          <Search className="h-5 w-5" />
        </button>

        {/* Notification Bell Dropdown */}
        <div className="relative">
          <button 
            onClick={() => { setShowNotifications(!showNotifications); setShowProfile(false); }}
            className={`p-2.5 rounded-xl border border-slate-800/80 transition-all text-slate-400 hover:text-white hover:bg-slate-900/60 relative ${
              showNotifications ? 'bg-slate-900 text-white border-slate-700' : ''
            }`}
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-slate-950 animate-pulse" />
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 glass border border-slate-800 rounded-2xl shadow-xl py-2 overflow-hidden z-50 animate-slide-up">
              <div className="px-4 py-2 border-b border-slate-800/80 flex justify-between items-center">
                <span className="font-semibold text-xs text-white">Notifications</span>
                <span className="text-[10px] text-indigo-400 cursor-pointer hover:underline">Mark all read</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/50">

                {/* Loading */}
                {notifLoading && (
                  <div className="flex items-center justify-center gap-2 py-8 text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-xs">Loading…</span>
                  </div>
                )}

                {/* Error */}
                {!notifLoading && notifError && (
                  <div className="px-4 py-6 text-center">
                    <p className="text-xs text-rose-400">{notifError}</p>
                  </div>
                )}

                {/* Empty */}
                {!notifLoading && !notifError && notifications.length === 0 && (
                  <div className="px-4 py-8 text-center space-y-1">
                    <Bell className="h-6 w-6 text-slate-600 mx-auto" />
                    <p className="text-xs text-slate-400">No notifications yet.</p>
                    <p className="text-[10px] text-slate-600">Run a scan to see events here.</p>
                  </div>
                )}

                {/* Real notifications */}
                {!notifLoading && !notifError && notifications.map((n, i) => (
                  <div key={i} className="px-4 py-3 hover:bg-slate-900/30 flex gap-3 cursor-pointer">
                    <span className={`h-2 w-2 rounded-full mt-1.5 shrink-0 ${SEVERITY_DOT[n.severity]}`} />
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {SEVERITY_ICON[n.severity]}
                        <p className="font-medium text-xs text-white truncate">{n.title}</p>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal line-clamp-2">{n.message}</p>
                      <p className="text-[9px] text-slate-500">{relativeTime(n.timestamp)}</p>
                    </div>
                  </div>
                ))}

              </div>
            </div>
          )}
        </div>

        {/* User Profile Button Dropdown */}
        <div className="relative">
          <button 
            onClick={() => { setShowProfile(!showProfile); setShowNotifications(false); }}
            className={`flex items-center gap-2 p-1.5 pr-2 rounded-xl border border-slate-800/80 transition-all text-slate-400 hover:text-white hover:bg-slate-900/60 ${
              showProfile ? 'bg-slate-900 text-white border-slate-700' : ''
            }`}
          >
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-violet-500 flex items-center justify-center font-bold text-xs text-white uppercase shadow-sm">
              {initials}
            </div>
            <span className="text-xs font-semibold text-slate-200 hidden md:inline">{user.name}</span>
            <ChevronDown className="h-3 w-3 text-slate-500" />
          </button>

          {showProfile && (
            <div className="absolute right-0 mt-2 w-48 glass border border-slate-800 rounded-2xl shadow-xl py-1 z-50 animate-slide-up">
              <div className="px-4 py-2 border-b border-slate-800/80 text-xs">
                <p className="font-semibold text-white">{user.name}</p>
                <p className="text-slate-500 text-[10px] truncate">{user.email}</p>
              </div>
              <button className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-900/40 text-left transition-colors">
                <User className="h-3.5 w-3.5 text-slate-400" /> Profile
              </button>
              <button className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-900/40 text-left transition-colors">
                <SettingsIcon className="h-3.5 w-3.5 text-slate-400" /> Settings
              </button>
              <span className="block h-px bg-slate-800/80 my-1" />
              <button 
                onClick={() => {
                  localStorage.removeItem('user');
                  localStorage.removeItem('token');
                  localStorage.removeItem('lastScanId');
                  navigate('/login');
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-400 hover:text-rose-350 hover:bg-slate-900/40 text-left transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
