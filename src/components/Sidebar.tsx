import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  UploadCloud, 
  Network, 
  ShieldAlert, 
  Lightbulb, 
  FileText,
  History,
  Settings as SettingsIcon,
  X
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const menuItems = [
    { name: 'Dashboard',        path: '/',               icon: LayoutDashboard },
    { name: 'Upload Project',   path: '/upload',         icon: UploadCloud     },
    { name: 'Dependency Graph', path: '/graph',          icon: Network         },
    { name: 'Risk Assessment',  path: '/risk',           icon: ShieldAlert     },
    { name: 'Recommendations',  path: '/recommendations',icon: Lightbulb       },
    { name: 'Reports',          path: '/reports',        icon: FileText        },
    { name: 'Scan History',     path: '/history',        icon: History         },
    { name: 'Settings',         path: '/settings',       icon: SettingsIcon    },
  ];

  return (
    <>
      {/* Mobile Drawer Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-45 bg-slate-950/60 backdrop-blur-sm lg:hidden transition-opacity duration-300"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside 
        className={`fixed lg:sticky top-[69px] lg:top-[69px] left-0 z-50 h-[calc(100vh-69px)] w-64 glass border-r border-slate-800/80 transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full justify-between p-4">
          {/* Menu Title / Mobile Close */}
          <div className="space-y-4">
            <div className="flex justify-between items-center lg:hidden pb-2 border-b border-slate-800/80">
              <span className="text-xs font-semibold uppercase text-slate-500 tracking-wider">Navigation</span>
              <button 
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900/60 border border-slate-800/60 focus:outline-none"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="space-y-1.5">
              {menuItems.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) => 
                    `flex items-center gap-3 px-4 py-3 text-xs font-semibold rounded-xl transition-all duration-150 ${
                      isActive 
                        ? 'bg-indigo-600/15 border border-indigo-500/35 text-indigo-300 shadow-md shadow-indigo-500/5' 
                        : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                    }`
                  }
                >
                  <item.icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Sidebar Footer */}
          <div className="border-t border-slate-800/80 pt-4 text-[10px] text-slate-500 space-y-1">
            <div className="flex justify-between items-center">
              <span>Platform Version</span>
              <span className="font-semibold text-slate-400">v1.2.0</span>
            </div>
            <div>
              &copy; {new Date().getFullYear()} VulnSight Inc.
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
