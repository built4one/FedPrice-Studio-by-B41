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
import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';

export default function LandingPage() {
  const [mounted, setMounted] = useState(false);
  const { user, signInWithGoogle, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    setTimeout(() => setMounted(true), 0);
  }, []);

  const handleAction = async () => {
    if (user) {
      router.push('/dashboard');
    } else {
      await signInWithGoogle();
      router.push('/dashboard');
    }
  };

  if (!mounted || loading) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-700 font-sans selection:bg-blue-500/30">
      {/* Navbar */}
      <nav className="border-b border-slate-200 bg-slate-50/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-slate-800 flex items-center justify-center font-bold text-white uppercase text-xs shadow-sm">
              FPS
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm tracking-tight text-slate-900 font-bold">Federal Pricing Studio</span>
              <span className="font-mono text-[9px] tracking-widest text-slate-500 uppercase">by B41</span>
            </div>
          </div>
          <div className="flex items-center gap-6">
             {user ? (
               <Link href="/dashboard" className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 hover:text-blue-600 transition-colors flex items-center">
                 Go to Portfolio <ArrowRight className="inline w-3 h-3 ml-1"/>
               </Link>
             ) : (
               <button onClick={handleAction} className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 hover:text-blue-600 transition-colors">
                 Sign In
               </button>
             )}
          </div>
        </div>
      </nav>

      <main>
        {/* Hero Area */}
        <section className="relative pt-24 pb-32 px-6 lg:px-8 overflow-hidden">
          <div className="max-w-4xl mx-auto relative z-10 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 border border-slate-200 bg-white text-slate-600 text-[10px] font-mono tracking-widest mb-8 uppercase font-bold shadow-sm">
              <ActivitySquare className="w-3 h-3" />
              Analytical Decision Support
            </div>
            
            <h1 className="text-4xl md:text-6xl font-medium tracking-tight text-slate-900 mb-8 leading-[1.1]">
              Know how to price<br/>before you bid.
            </h1>
            
            <p className="text-lg text-slate-600 max-w-2xl mx-auto mb-12">
              The AI-native federal opportunity pricing and price-to-win workspace for government contractors. Upload a solicitation, assess the competitive field, benchmark the market, and develop a defensible price-to-win strategy.
            </p>

            <button onClick={handleAction} className="inline-flex items-center justify-center px-8 py-4 bg-slate-900 text-white font-mono text-sm tracking-widest uppercase hover:bg-slate-800 transition-colors group">
              {user ? 'Open Workspace' : 'Sign In to Start'}
              <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
            </button>
            <div className="mt-8 text-xs text-slate-500 max-w-xl mx-auto border-t border-slate-200 pt-6">
              <strong>Notice:</strong> Federal Pricing Studio provides analytical decision support. It does not certify regulatory compliance, guarantee award outcomes, or replace authorized pricing, accounting, contracts, legal, or executive review.
            </div>
          </div>
        </section>

        {/* The Modules Area */}
        <section className="py-20 px-6 lg:px-8 bg-white/50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-sm font-mono tracking-widest text-slate-500 uppercase mb-4">The Workflow</h2>
              <p className="text-slate-600 max-w-2xl mx-auto">Access the AI-powered intelligence workflow designed to help you interpret what an opportunity means competitively, and develop actionable strategies before you bid.</p>
            </div>
            
            <div className="grid md:grid-cols-2 gap-8 lg:grid-cols-3">
              
              {/* Layer 1: Deal Intelligence */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-white border border-slate-200 flex items-center justify-center mb-6 text-slate-700 shadow-sm">
                  <Database className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Deal Intelligence
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Upload your solicitation. Our extraction engine parses the core deal facts, agency, scope, evaluation posture, and incumbent clues.
                </p>
              </div>

              {/* Layer 2: Competitive Landscape */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-white border border-slate-200 flex items-center justify-center mb-6 text-slate-700 shadow-sm">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Incumbent & Competitors
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Assess whether the incumbent is vulnerable. Synthesize competitive history and market data to inform wrap rates.
                </p>
              </div>

              {/* Layer 3: Market Benchmarks */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-white border border-slate-200 flex items-center justify-center mb-6 text-slate-700 shadow-sm">
                  <Cpu className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Market Benchmarks
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Organize public award history and structured data. Compare market rate spreads from 10th percentile floor to 90th percentile ceiling.
                </p>
              </div>

              {/* Layer 4: Modeler */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-white border border-slate-200 flex items-center justify-center mb-6 text-slate-700 shadow-sm">
                  <TerminalSquare className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Price Modeling
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Cascading waterfall math. Input your base labor rates and dynamically adjust indirect cost pools to instantly structure your Fully Burdened Rates.
                </p>
              </div>

              {/* Layer 5: PTW Recommendation */}
              <div className="border border-slate-200 bg-slate-50 p-8 h-full flex flex-col">
                <div className="w-12 h-12 bg-white border border-slate-200 flex items-center justify-center mb-6 text-slate-700 shadow-sm">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-medium text-slate-900 mb-3 flex items-center gap-3">
                  Executive PTW Brief
                </h3>
                <p className="text-slate-600 text-sm mb-6 flex-1">
                  Synthesize the intelligence into a Price-to-Win defensible recommendation with a target range, confidence level, and key risks tracking.
                </p>
              </div>

            </div>
          </div>
        </section>
        
        {/* Footer */}
        <footer className="border-t border-slate-200 py-6 px-6 lg:px-8 flex flex-col justify-center items-center bg-slate-50 gap-4 mt-12">
          <div className="text-[10px] text-slate-400 uppercase text-center font-mono flex items-center gap-2">
            &copy; 2026 Federal Pricing Studio by B41.
          </div>
        </footer>
      </main>
    </div>
  );
}
