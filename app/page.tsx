'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  ShieldCheck, 
  TerminalSquare, 
  Database, 
  ChevronRight, 
  ActivitySquare, 
  Cpu, 
  Lock,
  ArrowRight
} from 'lucide-react';
import Link from 'next/link';

export default function LandingPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTimeout(() => setMounted(true), 0);
  }, []);

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-700 font-sans selection:bg-blue-500/30">
      {/* Navbar */}
      <nav className="border-b border-slate-200 bg-slate-50/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center font-bold text-slate-900 uppercase text-xs shadow-sm">
              PTW
            </div>
            <span className="font-mono text-xs tracking-tighter text-slate-600 uppercase font-bold">Intelligence Suite</span>
          </div>
          <div className="flex items-center gap-6">
             <Link href="/dashboard" className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 hover:text-blue-600 transition-colors">
               Go to Dashboard <ArrowRight className="inline w-3 h-3 ml-1"/>
             </Link>
          </div>
        </div>
      </nav>

      <main>
        {/* Hero Area */}
        <section className="relative pt-24 pb-32 px-6 lg:px-8 overflow-hidden">
          <div className="max-w-4xl mx-auto relative z-10 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 border border-blue-500/30 bg-blue-500/10 text-blue-700 text-[10px] font-mono tracking-widest mb-8 uppercase font-bold">
              <ActivitySquare className="w-3 h-3 animate-pulse" />
              AI-Powered Bid Intelligence
            </div>
            
            <h1 className="text-4xl md:text-6xl font-medium tracking-tight text-slate-900 mb-8 leading-[1.1]">
              Know how to price<br/>before you bid.
            </h1>
            
            <p className="text-lg text-slate-600 max-w-2xl mx-auto mb-12">
              The AI-powered bid intelligence platform for government contractors. Upload a solicitation, assess the competitive field, benchmark the market, and develop a defensible price-to-win strategy.
            </p>

            <Link href="/dashboard" className="inline-flex items-center justify-center px-8 py-4 bg-slate-900 text-white font-mono text-sm tracking-widest uppercase hover:bg-slate-800 transition-colors group">
              Open Workspace
              <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </section>

        {/* The Modules Area */}
        <section className="py-20 px-6 lg:px-8 bg-white/50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-sm font-mono tracking-widest text-slate-500 uppercase mb-4">The 5 Core Intelligence Layers</h2>
              <p className="text-slate-600 max-w-2xl mx-auto">Access the AI-powered intelligence workflow designed to help you interpret what an opportunity means competitively, and develop actionable strategies before you bid.</p>
            </div>
            
            <div className="grid md:grid-cols-2 gap-8 lg:grid-cols-3">
              
              {/* Layer 1: Deal Intelligence */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-6 text-amber-700">
                  <Database className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-slate-400 font-bold mb-2 uppercase">Layer 01</div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Deal Intelligence
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Upload your solicitation. Our extraction engine parses the core deal facts, agency, scope, Evaluation posture, and incumbent clues.
                </p>
                <div className="flex gap-3">
                  <span className="text-[10px] font-mono tracking-widest text-slate-500 uppercase border border-slate-200 px-2 py-1 bg-white">NLP Extraction</span>
                </div>
              </div>

              {/* Layer 2: Competitive Landscape */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-orange-500/10 border border-orange-500/30 flex items-center justify-center mb-6 text-orange-700">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-slate-400 font-bold mb-2 uppercase">Layer 02</div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Incumbent & Competitors
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Assess whether the incumbent is vulnerable. Synthesize GAO protests, FOIA releases, and financial data to reverse-engineer competitor wrap rates.
                </p>
                <div className="flex gap-3">
                  <span className="text-[10px] font-mono tracking-widest text-slate-500 uppercase border border-slate-200 px-2 py-1 bg-white">Threat Matrix</span>
                </div>
              </div>

              {/* Layer 3: Market Benchmarks */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mb-6 text-emerald-700">
                  <Cpu className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-slate-400 font-bold mb-2 uppercase">Layer 03</div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Market Benchmarks
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Query public award history, GSA CALC+, and BLS data. Compare market rate spreads from 10th percentile floor to 90th percentile ceiling.
                </p>
                <div className="flex gap-3">
                  <span className="text-[10px] font-mono tracking-widest text-slate-500 uppercase border border-slate-200 px-2 py-1 bg-white">Labor Rates</span>
                </div>
              </div>

              {/* Layer 4: Modeler */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mb-6 text-blue-700">
                  <TerminalSquare className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-slate-400 font-bold mb-2 uppercase">Layer 04</div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Price Modeling
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Cascading waterfall math. Input your base labor rates and dynamically adjust indirect cost pools to instantly structure your Fully Burdened Rates.
                </p>
                <div className="flex gap-3">
                  <span className="text-[10px] font-mono tracking-widest text-slate-500 uppercase border border-slate-200 px-2 py-1 bg-white">FBR Engine</span>
                </div>
              </div>

              {/* Layer 5: PTW Recommendation */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-purple-500/10 border border-purple-500/30 flex items-center justify-center mb-6 text-purple-700">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-slate-400 font-bold mb-2 uppercase">Layer 05</div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Executive PTW Brief
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Synthesize the intelligence into a Price-to-Win defensible recommendation with a target range, confidence level, and key risks tracking.
                </p>
                <div className="flex gap-3">
                  <span className="text-[10px] font-mono tracking-widest text-slate-500 uppercase border border-slate-200 px-2 py-1 bg-white">Document Builder</span>
                </div>
              </div>

            </div>
          </div>
        </section>
        
        {/* Footer */}
        <footer className="border-t border-slate-200 py-6 px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center bg-slate-50 gap-4 mt-12">
          <div className="flex gap-4 md:gap-6 text-[9px] text-slate-400 font-mono uppercase">
            <span>Session: PTW-2026-X</span>
            <span className="hidden sm:inline">Encryption: AES-256-GCM</span>
          </div>
          <div className="text-[9px] text-slate-400 uppercase text-center md:text-right flex items-center gap-2">
            <ShieldCheck className="w-3 h-3" />
            &copy; 2026 PTW Intelligence Suite.
          </div>
        </footer>
      </main>
    </div>
  );
}
