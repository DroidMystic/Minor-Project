"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/utils/supabase/client';

export default function SettingsPage() {
  const [profile, setProfile] = useState<any>(null);
  const [autoDelay, setAutoDelay] = useState(true);
  const [emailNotifs, setEmailNotifs] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
         setIsLoading(false);
         return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();
        
      if (!error && data) {
        setProfile({ ...data, email: session.user.email });
      }
      setIsLoading(false);
    };

    fetchProfile();
  }, []);

  return (
    <div className="p-10 w-full h-full overflow-y-auto custom-scrollbar flex flex-col items-center">
      <div className="max-w-3xl w-full">
        <h1 className="text-3xl font-bold text-white mb-8">Settings</h1>
        
        {isLoading ? (
          <div className="flex items-center justify-center p-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div></div>
        ) : (
          <div className="space-y-8 pb-20">
            <section className="bg-slate-800/40 rounded-3xl border border-slate-700/50 p-8 shadow-xl">
              <h2 className="text-xl font-semibold text-white mb-6">Profile Details</h2>
              <div className="flex items-center gap-6 mb-8">
                <div className="w-20 h-20 rounded-full bg-slate-700 flex items-center justify-center border-4 border-slate-800 text-3xl shadow-lg relative overflow-hidden group cursor-pointer">
                  <span className="group-hover:opacity-10 transition-opacity">👩‍🚀</span>
                  <div className="absolute inset-0 bg-black/50 hidden group-hover:flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                     <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  </div>
                </div>
                <div>
                  <button className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm font-medium shadow">Change Avatar</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-6">
                 <div>
                   <label className="block text-xs font-semibold tracking-wide text-slate-400 mb-2 uppercase">Full Name</label>
                   <input 
                     type="text" 
                     value={profile?.full_name || 'Anonymous Traveler'} 
                     onChange={(e) => setProfile({...profile, full_name: e.target.value})}
                     className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none" 
                   />
                 </div>
                 <div>
                   <label className="block text-xs font-semibold tracking-wide text-slate-400 mb-2 uppercase">Email</label>
                   <input 
                     type="text" 
                     disabled 
                     value={profile?.email || 'Not Signed In'} 
                     className="w-full bg-slate-900/50 border border-slate-700/50 rounded-xl px-4 py-3 text-slate-500 outline-none cursor-not-allowed" 
                   />
                 </div>
              </div>
              <div className="mt-6 flex justify-end">
                <button className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors font-medium shadow-lg hover:-translate-y-0.5 transform">Save Changes</button>
              </div>
            </section>

            <section className="bg-slate-800/40 rounded-3xl border border-slate-700/50 p-8 shadow-xl">
              <h2 className="text-xl font-semibold text-white mb-6">Nexus AI Preferences</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-5 bg-slate-900/50 rounded-2xl border border-slate-700 hover:border-slate-600 transition-colors">
                  <div>
                    <h4 className="text-white font-medium">Auto-Delay Reservations</h4>
                    <p className="text-sm text-slate-400 mt-1">Allow the Nexus AI Concierge to automatically push your reservations back if severe traffic is detected.</p>
                  </div>
                  <div 
                    onClick={() => setAutoDelay(!autoDelay)} 
                    className={`w-14 h-7 rounded-full relative cursor-pointer transition-colors duration-300 ${autoDelay ? 'bg-indigo-500' : 'bg-slate-700'}`}
                  >
                    <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform duration-300 shadow-md ${autoDelay ? 'right-1 scale-100' : 'left-1'}`}></div>
                  </div>
                </div>
                
                <div className="flex items-center justify-between p-5 bg-slate-900/50 rounded-2xl border border-slate-700 hover:border-slate-600 transition-colors">
                  <div>
                    <h4 className="text-white font-medium">Email Notifications</h4>
                    <p className="text-sm text-slate-400 mt-1">Receive an email to your registered inbox when the AI reschedules an itinerary item.</p>
                  </div>
                  <div 
                    onClick={() => setEmailNotifs(!emailNotifs)} 
                    className={`w-14 h-7 rounded-full relative cursor-pointer transition-colors duration-300 ${emailNotifs ? 'bg-indigo-500' : 'bg-slate-700'}`}
                  >
                    <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform duration-300 shadow-md ${emailNotifs ? 'right-1' : 'left-1'}`}></div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
