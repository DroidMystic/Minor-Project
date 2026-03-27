"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/utils/supabase/client';

export default function TripsPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTripName, setNewTripName] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  // Fetch trips from Supabase real Database!
  useEffect(() => {
    const fetchTrips = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setTrips(data);
      }
      setIsLoading(false);
    };

    fetchTrips();

    // Subscribe to live trip creations
    const channel = supabase
      .channel('schema-db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, fetchTrips)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const handleAddTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTripName.trim()) return;
    
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
       alert("You must be signed in to create a trip!");
       return;
    }

    // Insert into Supabase
    const { error } = await supabase.from('trips').insert({
      user_id: session.user.id,
      name: newTripName,
      dates: "Upcoming",
      stops: 0,
      status: "Planning"
    });

    if (error) {
       console.error("Error creating trip:", error);
    } else {
       setNewTripName("");
       setIsModalOpen(false);
    }
  };

  return (
    <div className="p-10 w-full h-full flex flex-col relative">
      <div className="flex justify-between items-end mb-8 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">Your Trips</h1>
          <p className="text-slate-400 mt-2">Manage your historical and upcoming itineraries.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-medium shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 transform active:scale-95"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Trip
        </button>
      </div>
      
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      ) : trips.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
            <svg className="w-16 h-16 mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p>You haven't planned any trips yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 overflow-y-auto custom-scrollbar content-start flex-1">
          {trips.map((trip) => (
            <div key={trip.id} className="bg-slate-800/50 backdrop-blur-md rounded-2xl border border-slate-700/50 p-6 hover:border-indigo-500/50 transition-all cursor-pointer group hover:bg-slate-800/80 hover:-translate-y-1">
              <div className="w-full h-32 bg-indigo-500/10 rounded-xl mb-4 flex items-center justify-center overflow-hidden relative shadow-inner">
                <svg className="w-10 h-10 text-indigo-400 opacity-50 absolute transition-transform group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="font-semibold text-lg text-white group-hover:text-indigo-400 transition-colors">{trip.name}</h3>
              <p className="text-sm text-slate-400 mb-4">{trip.dates}</p>
              <div className="flex gap-2">
                <span className="text-xs px-2 py-1 rounded bg-slate-700 text-slate-300">{trip.stops} stops</span>
                <span className={`text-xs px-2 py-1 rounded ${trip.status === 'Planning' ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' : 'bg-slate-700 text-slate-400'}`}>
                  {trip.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Creation Modal */}
      {isModalOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <form onSubmit={handleAddTrip} className="bg-slate-900 border border-slate-700 p-8 rounded-3xl w-full max-w-md shadow-2xl flex flex-col transform">
            <h2 className="text-2xl font-bold text-white mb-2">Create New Trip</h2>
            <p className="text-slate-400 text-sm mb-6">Plan your next adventure with Nexus AI.</p>
            
            <label className="text-sm font-medium text-slate-300 mb-2">Destination or Name</label>
            <input 
              type="text" 
              autoFocus
              value={newTripName}
              onChange={(e) => setNewTripName(e.target.value)}
              placeholder="e.g. Skiing in Aspen" 
              className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 mb-8"
            />
            
            <div className="flex justify-end gap-3">
              <button 
                type="button" 
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 rounded-xl font-medium text-slate-400 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={!newTripName.trim()}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-xl font-medium shadow-lg transition-colors"
              >
                Save to Database
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
