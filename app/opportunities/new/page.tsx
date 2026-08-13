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
import { useAuth } from '@/components/auth-provider';
import { createOpportunity } from '@/lib/repositories/opportunities';
import { v4 as uuidv4 } from 'uuid';

export default function NewOpportunityRun() {
  const router = useRouter();
  const { user, organizationId, loading } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isHoveringDropZone, setIsHoveringDropZone] = useState(false);
  
  const [appState, setAppState] = useState<'input' | 'processing'>('input');
  
  const [steps, setSteps] = useState<{id: string, label: string, status: 'pending'|'active'|'complete'}[]>([
    { id: '1', label: 'Parsing Solicitation Materials...', status: 'pending' },
    { id: '2', label: 'Extracting Core Deal Facts...', status: 'pending' },
    { id: '3', label: 'Creating Opportunity Workspace...', status: 'pending' },
  ]);

  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  useEffect(() => {
    setTimeout(() => setMounted(true), 0);
  }, []);

  const handleRealSubmit = async (e?: React.FormEvent, uploadFile?: File) => {
    if (e) e.preventDefault();
    if (!inputValue && appState === 'input' && !uploadFile) return; 
    
    setAppState('processing');
    
    setSteps(prev => prev.map((s, i) => i === 0 ? { ...s, status: 'active' } : s));

    try {
      let base64Data = '';
      let mimeType = '';
      
      const fileToProcess = uploadFile || file;

      if (fileToProcess) {
        mimeType = fileToProcess.type;
        const arrayBuffer = await fileToProcess.arrayBuffer();
        base64Data = Buffer.from(arrayBuffer).toString('base64');
      }

      setSteps(prev => prev.map((s, idx) => {
        if (idx === 0) return { ...s, status: 'complete' };
        if (idx === 1) return { ...s, status: 'active' };
        return s;
      }));

      // Call API for real analysis
      const res = await fetch('/api/opportunities/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          noticeId: (!fileToProcess && inputValue) ? inputValue : undefined,
          title: fileToProcess ? fileToProcess.name.replace('.pdf', '') : inputValue,
          fileData: base64Data,
          mimeType: mimeType
        })
      });

      const data = await res.json();
      
      setSteps(prev => prev.map((s, idx) => {
        if (idx === 1) return { ...s, status: 'complete' };
        if (idx === 2) return { ...s, status: 'active' };
        return s;
      }));

      if (data.success && data.analysis) {
        // Save to Firestore on the client side
        const { saveArtifact } = await import('@/lib/repositories/artifacts');
        
        const oppId = "opp-" + uuidv4().substr(0, 8);
        
        await createOpportunity({
          id: oppId,
          organizationId: organizationId || 'default-org',
          title: data.extractedTitle,
          noticeId: (!fileToProcess && inputValue) ? inputValue : undefined,
          agency: data.extractedAgency,
          stage: 'intake',
          status: 'active'
        });
        
        await saveArtifact(oppId, 'agent-1', {
          ...data.analysis,
          opportunityRunId: oppId
        });

        setTimeout(() => {
          router.push(`/opportunities/${oppId}/overview`);
        }, 1000);
      } else {
        throw new Error(data.error || 'Failed to create opportunity');
      }
    } catch (e) {
      console.error("Failed to process opportunity", e);
      alert("Error: " + (e as Error).message);
      setAppState('input');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHoveringDropZone(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      setFile(droppedFile);
      setInputValue(droppedFile.name);
      handleRealSubmit(undefined, droppedFile);
    }
  };

  if (!mounted || loading) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <div className="w-full max-w-4xl mx-auto p-6 md:p-12 relative z-10 flex flex-col gap-6">
        
        {/* Navigation Bar */}
        <div className="flex justify-between items-center text-xs font-mono uppercase tracking-widest text-slate-500 pb-4 border-b border-slate-200">
          <Link href="/dashboard" className="flex items-center gap-2 hover:text-slate-900 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Portfolio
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
                  <h1 className="text-3xl font-medium tracking-tight text-slate-900 mb-3">Create Opportunity</h1>
                  <p className="text-slate-600">Upload solicitation materials or enter a SAM.gov Notice ID to initialize a new pricing intelligence workspace.</p>
                </div>

                <div 
                  className={`w-full border-2 border-dashed transition-all duration-300 p-12 bg-white text-center flex flex-col items-center justify-center relative group
                    ${isHoveringDropZone ? 'border-slate-800 bg-slate-100' : 'border-slate-300 hover:border-slate-500 hover:bg-slate-50'}`}
                  onDrop={handleDrop}
                  onDragOver={(e) => { e.preventDefault(); setIsHoveringDropZone(true); }}
                  onDragLeave={(e) => { e.preventDefault(); setIsHoveringDropZone(false); }}
                >
                  <label className="absolute inset-0 w-full h-full cursor-pointer z-10">
                    <input type="file" className="hidden" accept=".pdf,.doc,.docx,.txt" onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        const newFile = e.target.files[0];
                        setFile(newFile);
                        setInputValue(newFile.name);
                        handleRealSubmit(undefined, newFile);
                      }
                    }} />
                  </label>
                  
                  <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full border border-slate-200 mb-6 group-hover:scale-110 group-hover:border-slate-600 transition-all">
                    <UploadCloud className="w-8 h-8 text-slate-600 group-hover:text-slate-900" />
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

                    <form onSubmit={handleRealSubmit} className="flex gap-2">
                       <Search className="w-5 h-5 text-slate-400 absolute mt-3 ml-3" />
                       <input 
                         type="text" 
                         value={inputValue}
                         onChange={(e) => setInputValue(e.target.value)}
                         placeholder="Enter SAM.gov Notice ID..."
                         className="flex-1 bg-slate-50 border border-slate-300 pl-10 pr-4 py-3 font-mono text-sm focus:outline-none focus:border-slate-800 transition-all uppercase placeholder-slate-400"
                       />
                       <button 
                         type="submit"
                         disabled={!inputValue}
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
                 <div className="w-full border border-slate-200 bg-white p-8 shadow-sm relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-8 border-b border-slate-200 pb-4">
                      <div className="w-6 h-6 border-2 border-slate-800 border-t-transparent rounded-full animate-spin" />
                      <h2 className="text-sm font-mono tracking-widest text-slate-900 uppercase font-bold">Extraction Active</h2>
                    </div>

                    <div className="space-y-4 font-mono text-xs md:text-sm">
                      {steps.map((step) => (
                        <div key={step.id} className="flex flex-col gap-2">
                           <div className="flex items-center gap-3">
                             {step.status === 'complete' && <CheckCircle2 className="w-4 h-4 text-slate-800 shrink-0" />}
                             {step.status === 'active' && <span className="w-4 h-4 rounded-full bg-slate-400 animate-pulse shrink-0" />}
                             {step.status === 'pending' && <span className="w-4 h-4 border border-slate-200 rounded-full shrink-0" />}
                             
                             <span className={`uppercase tracking-wide ${
                               step.status === 'complete' ? 'text-slate-600' : 
                               step.status === 'active' ? 'text-slate-900 font-bold' : 
                               'text-slate-400'
                             }`}>
                                {step.label}
                             </span>
                           </div>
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
