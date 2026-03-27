"use client";

import React from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import RoutePanel from './RoutePanel';
import ChatbotOverlay from './ChatbotOverlay';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  
  // If the user is on the login/signup page, don't show the dashboard shell framework.
  if (pathname === '/auth') {
    return <>{children}</>;
  }

  // Otherwise, render the persistent application shell!
  return (
    <div className="flex flex-col-reverse md:flex-row h-[100dvh] bg-slate-950 font-sans text-slate-100 overflow-hidden relative selection:bg-indigo-500/30">
      {/* Persistent Left Navigation */}
      <Sidebar />
      
      {/* Dynamic Page Content injected by Next.js router */}
      <section className="flex-1 relative flex overflow-hidden">
        
        {/* The current main view (e.g. Map, Trips, Settings) */}
        <div className="flex-1 relative bg-slate-900 border-x border-slate-800/50 shadow-inner overflow-y-auto custom-scrollbar">
           {children}
           
           {/* Persistent Chatbot floats over everything inside the main view */}
           <ChatbotOverlay />
        </div>

        {/* Persistent Right Itinerary Panel */}
        <RoutePanel />
        
      </section>
    </div>
  );
}
