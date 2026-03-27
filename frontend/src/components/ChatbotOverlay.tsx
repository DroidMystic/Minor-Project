"use client";

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/utils/supabase/client';

export default function ChatbotOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{role: 'user' | 'assistant', text: string}[]>([
    { role: 'assistant', text: "Hi! I'm Nexus, your intelligent travel concierge. How can I help adjust your itinerary today?" }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user?.id || null);
    });
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || !userId) {
       if (!userId) alert("Please sign in first to use the Concierge!");
       return;
    }

    const userMsg = input.trim();
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('http://127.0.0.1:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, message: userMsg })
      });

      if (!response.ok) {
        throw new Error("Failed to connect to AI backend. Did you add the API keys to backend/.env and start uvicorn?");
      }

      const data = await response.json();
      setMessages(prev => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err: any) {
      setMessages(prev => [...prev, { role: 'assistant', text: "Error: " + err.message }]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) {
     return (
       <button 
         onClick={() => setIsOpen(true)}
         className="absolute bottom-20 md:bottom-6 right-4 md:right-6 z-40 bg-gradient-to-tr from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-full p-3.5 shadow-xl shadow-indigo-500/30 transform transition-all hover:-translate-y-1 flex items-center gap-2 group"
       >
         <span className="text-xl group-hover:animate-pulse">✨</span>
         <span className="hidden md:block font-medium pr-1 text-sm shadow-sm">Ask Nexus</span>
       </button>
     );
  }

  return (
    <div className="absolute bottom-20 md:bottom-6 right-4 md:right-6 w-[calc(100vw-32px)] md:w-80 bg-slate-900/95 backdrop-blur-2xl border border-slate-700/50 rounded-2xl shadow-2xl flex flex-col z-50 transform transition-all animate-in slide-in-from-bottom-8">
      {/* Header */}
      <div className="p-4 border-b border-slate-700/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <span className="text-lg">✨</span>
            </div>
            <div className="absolute top-0 right-0 w-3 h-3 bg-green-400 border-2 border-slate-900 rounded-full"></div>
          </div>
          <div>
            <h3 className="font-semibold text-white leading-tight">Nexus AI</h3>
            <p className="text-[10px] text-indigo-300 uppercase tracking-widest">Global Concierge</p>
          </div>
        </div>
        <button onClick={() => setIsOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors">
           <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      {/* Chat Area */}
      <div className="p-4 h-64 overflow-y-auto space-y-4 custom-scrollbar">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex gap-3 max-w-[90%] ${msg.role === 'user' ? 'ml-auto justify-end' : ''}`}>
            {msg.role === 'assistant' && (
              <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex-shrink-0 flex items-center justify-center">
                 <span className="text-xs">🤖</span>
              </div>
            )}
            <div className={`${msg.role === 'user' ? 'bg-indigo-600 rounded-tr-none' : 'bg-slate-800 rounded-tl-none'} rounded-2xl p-3 shadow-sm border ${msg.role === 'user' ? 'border-indigo-500 shadow-indigo-600/20' : 'border-slate-700/50'}`}>
              <p className={`text-sm ${msg.role === 'user' ? 'text-white' : 'text-slate-200'} whitespace-pre-wrap`}>{msg.text}</p>
            </div>
          </div>
        ))}
        {loading && (
           <div className="flex gap-3 max-w-[90%]">
             <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex-shrink-0 flex items-center justify-center">
                 <span className="text-xs animate-bounce">🤖</span>
             </div>
             <div className="bg-slate-800 rounded-2xl rounded-tl-none p-3 border border-slate-700/50">
               <span className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse inline-block mr-1"></span>
               <span className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse inline-block mr-1" style={{ animationDelay: '0.2s' }}></span>
               <span className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse inline-block" style={{ animationDelay: '0.4s' }}></span>
             </div>
           </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 border-t border-slate-700/50">
        <div className="relative flex gap-2">
          <input 
            type="text" 
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder="E.g. I'm stuck in traffic, push lunch back 30 mins." 
            className="w-full bg-slate-800 text-sm text-white rounded-xl pl-4 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 placeholder-slate-500"
          />
          <button 
            onClick={handleSend}
            disabled={loading}
            className="w-12 h-12 flex-shrink-0 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 rounded-xl flex items-center justify-center transition-colors"
          >
            <svg className="w-5 h-5 text-white transform -rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
