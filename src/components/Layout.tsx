import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

const Layout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <Navbar onMenuToggle={() => setSidebarOpen(!sidebarOpen)} />

      {/* Main Container Layout */}
      <div className="flex-1 flex relative">
        {/* Left Navigation Sidebar */}
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* Right Main Content Panel */}
        <main className="flex-1 w-full p-4 md:p-6 lg:p-8 overflow-y-auto max-h-[calc(100vh-69px)]">
          <div className="max-w-7xl mx-auto">
            {/* Child Routes Render Here */}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
