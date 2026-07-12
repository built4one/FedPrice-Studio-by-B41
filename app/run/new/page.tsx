'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  UploadCloud, 
  Search, 
  TerminalSquare, 
  ArrowLeft,
  CheckCircle2,
  Database
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function NewOpportunityRun() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [sowText, setSowText] = useState('');
  const [isHoveringDropZone, setIsHoveringDropZone] = useState(false);
  
  const [appState, setAppState] = useState<'input' | 'processing'>('input');
  
  const [steps, setSteps] = useState<{id: string, label: string, status: 'pending'|'active'|'complete'}[]>([
    { id: '1', label: 'Parsing Solicitation Materials...', status: 'pending' },
    { id: '2', label: 'Extracting Core Deal Facts...', status: 'pending' },
    { id: '3', label: 'Identifying Potential Competitors...', status: 'pending' },
    { id: '4', label: 'Initializing PTW Workspace...', status: 'pending' },
  ]);

  useEffect(() => {
    setTimeout(() => setMounted(true), 0);
  }, []);

  const handleSimulatedSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue && !sowText && appState === 'input') return; 
    
    setAppState('processing');
    
    let currentStep = 0;
    setSteps(prev => prev.map((s, i) => i === 0 ? { ...s, status: 'active' } : s));

    const interval = setInterval(() => {
      setSteps(prev => prev.map((s, idx) => {
        if (idx < currentStep) return { ...s, status: 'complete' };
        if (idx === currentStep) return { ...s, status: 'active' };
        return s;
      }));
      currentStep++;
      if (currentStep > steps.length) {
        clearInterval(interval);
        setTimeout(() => {
          router.push('/run/run-w911qx'); // redirect to our mock run
        }, 500);
      }
    }, 800);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHoveringDropZone(false);
    setInputValue('Solicitation_W911QX-26-R-0012.pdf');
    handleSimulatedSubmit();
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <div className="w-full max-w-4xl mx-auto p-6 md:p-12 relative z-10 flex flex-col gap-6">
        
        {/* Navigation Bar */}
        <div className="flex justify-between items-center text-xs font-mono uppercase tracking-widest text-slate-500 pb-4 border-b border-slate-200">
          <Link href="/dashboard" className="flex items-center gap-2 hover:text-slate-900 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>
          <div className="text-slate-500 flex items-center gap-2 font-bold">
            <Database className="w-4 h-4" /> INTAKE NODE
          </div>
        </div>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col mt-8">
          <AnimatePresence mode="wait">
            
            {appState === 'input' && (
              <motion.div 
                key="input"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                className="flex flex-col items-center justify-center w-full"
              >
                <div className="text-center mb-8">
                  <h1 className="text-3xl font-medium tracking-tight text-slate-900 mb-3">Create Opportunity Run</h1>
                  <p className="text-slate-600">Upload solicitation materials to initialize a new pricing intelligence workspace.</p>
                </div>

                <div 
                  className={`w-full border-2 border-dashed transition-all duration-300 p-12 bg-white text-center flex flex-col items-center justify-center relative group
                    ${isHoveringDropZone ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-slate-500 hover:bg-slate-50'}`}
                  onDrop={handleDrop}
                  onDragOver={(e) => { e.preventDefault(); setIsHoveringDropZone(true); }}
                  onDragLeave={(e) => { e.preventDefault(); setIsHoveringDropZone(false); }}
                >
                  <label className="absolute inset-0 w-full h-full cursor-pointer z-10">
                    <input type="file" className="hidden" accept=".pdf,.doc,.docx,.txt" onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        setInputValue(e.target.files[0].name);
                        handleSimulatedSubmit();
                      }
                    }} />
                  </label>
                  
                  <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full border border-slate-200 mb-6 group-hover:scale-110 group-hover:border-slate-600 transition-all">
                    <UploadCloud className="w-8 h-8 text-slate-600 group-hover:text-blue-600" />
                  </div>
                  
                  <h3 className="text-xl font-medium text-slate-900 mb-2 uppercase tracking-wide">Secure File Drop</h3>
                  <p className="text-sm font-mono text-slate-500 mb-8 max-w-md mx-auto leading-relaxed">
                    Drop a SAM.gov Solicitation, Draft RFP, PWS, or SOW document here.
                  </p>

                  <div className="w-full max-w-md flex flex-col gap-4 relative z-20" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-4">
                      <div className="flex-1 h-px bg-slate-200" />
                      <span className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest">OR</span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>

                    <form onSubmit={handleSimulatedSubmit} className="flex gap-2">
                       <Search className="w-5 h-5 text-slate-400 absolute mt-3 ml-3" />
                       <input 
                         type="text" 
                         value={inputValue}
                         onChange={(e) => setInputValue(e.target.value)}
                         placeholder="Enter SAM.gov Notice ID..."
                         className="flex-1 bg-slate-50 border border-slate-300 pl-10 pr-4 py-3 font-mono text-sm focus:outline-none focus:border-blue-500 transition-all uppercase placeholder-slate-400"
                       />
                       <button 
                         type="submit"
                         disabled={!inputValue && !sowText}
                         className="bg-slate-900 text-white font-mono text-xs uppercase tracking-widest px-6 hover:bg-slate-800 transition-colors disabled:opacity-50"
                       >
                         Start
                       </button>
                    </form>
                  </div>
                </div>
              </motion.div>
            )}

            {appState === 'processing' && (
              <motion.div 
                key="processing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex flex-col items-center justify-center py-12"
              >
                 <div className="w-full border border-slate-200 bg-white p-8 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-5">
                      <TerminalSquare className="w-32 h-32 text-blue-600" />
                    </div>
                    
                    <div className="flex items-center gap-3 mb-8 border-b border-slate-200 pb-4">
                      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      <h2 className="text-sm font-mono tracking-widest text-blue-700 uppercase font-bold">Layer 01 Extraction Active</h2>
                    </div>

                    <div className="space-y-4 font-mono text-xs md:text-sm">
                      {steps.map((step) => (
                        <div key={step.id} className="flex flex-col gap-2">
                           <div className="flex items-center gap-3">
                             {step.status === 'complete' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                             {step.status === 'active' && <span className="w-4 h-4 rounded-full bg-blue-500 animate-pulse shrink-0" />}
                             {step.status === 'pending' && <span className="w-4 h-4 border border-slate-200 rounded-full shrink-0" />}
                             
                             <span className={`uppercase tracking-wide ${
                               step.status === 'complete' ? 'text-slate-600' : 
                               step.status === 'active' ? 'text-slate-900 font-bold' : 
                               'text-slate-400'
                             }`}>
                                {step.label}
                             </span>
                           </div>
                           
                           {step.status === 'active' && (
                             <motion.div 
                               initial={{ opacity: 0, height: 0 }} 
                               animate={{ opacity: 1, height: 'auto' }} 
                               className="ml-7 text-[10px] text-slate-500 overflow-hidden"
                             >
                               {Array.from({ length: 3 }).map((_, i) => (
                                 <div key={i} className="animate-pulse">
                                   0x{(Math.random() * 0xFFFFF << 0).toString(16).toUpperCase()} ... [OK]
                                 </div>
                               ))}
                             </motion.div>
                           )}
                        </div>
                      ))}
                    </div>
                 </div>
              </motion.div>
            )}

          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
