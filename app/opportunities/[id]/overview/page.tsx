'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  ArrowLeft, 
  Database,
  Lock,
  Cpu,
  TerminalSquare,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  ActivitySquare,
  Settings
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '@/components/auth-provider';
import { getOpportunityById, Opportunity } from '@/lib/repositories/opportunities';

export default function OpportunityOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const { user, loading } = useAuth();
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  useEffect(() => {
    async function loadOpp() {
      try {
        const opp = await getOpportunityById(id);
        if (opp) {
          setOpportunity(opp);
        } else {
          router.push('/dashboard');
        }
      } catch (e) {
        console.error(e);
        router.push('/dashboard');
      } finally {
        setDataLoading(false);
      }
    }
    if (id) {
      loadOpp();
    }
  }, [id, router]);

  if (loading || dataLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-mono text-sm">Loading Workspace...</div>;
  }

  if (!opportunity) return null;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="text-slate-400 hover:text-white transition-colors flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Portfolio
          </Link>
          <span className="text-slate-700">|</span>
          <span className="text-slate-300">Opportunity Workspace</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400">Status:</span>
          <span className="text-white font-bold">{opportunity.status}</span>
        </div>
      </div>

      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-2">
              <span className="text-slate-900">{opportunity.noticeId || 'NO-NOTICE-ID'}</span>
              <span>/</span>
              <span>{opportunity.agency || 'UNKNOWN AGENCY'}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-medium tracking-tight text-slate-900 mb-2">
              {opportunity.title}
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Opportunity is in the <strong className="uppercase">{opportunity.stage}</strong> stage. 
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <button className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-200 transition-colors flex items-center gap-2">
              <Settings className="w-4 h-4" /> Settings
            </button>
            <button className="px-4 py-2 bg-slate-900 text-white text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-800 transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Export
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl mx-auto w-full flex flex-col lg:flex-row items-stretch border-x border-slate-200 bg-white">
        
        {/* Left Sidebar - Layer Navigation */}
        <div className="w-full lg:w-64 border-r border-slate-200 bg-slate-50 flex-shrink-0 flex flex-col">
          <div className="p-4 border-b border-slate-200 text-xs font-mono uppercase tracking-widest font-bold text-slate-400">
            Workflow Steps
          </div>
          <div className="flex flex-col p-2 gap-1 flex-1">
            <Link href={`/opportunities/${id}/intake`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <Database className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Intake</span>
            </Link>
            <Link href={`/opportunities/${id}/intelligence`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <Lock className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Intelligence</span>
            </Link>
            <Link href={`/opportunities/${id}/pricing`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <TerminalSquare className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Pricing</span>
            </Link>
            <Link href={`/opportunities/${id}/scenarios`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <Cpu className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Scenarios</span>
            </Link>
            <Link href={`/opportunities/${id}/decision`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <ShieldCheck className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Decision</span>
            </Link>
            <Link href={`/opportunities/${id}/deliverables`} className="flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900">
               <FileText className="w-4 h-4 text-slate-400" />
               <span className="flex-1 font-bold">Deliverables</span>
            </Link>
          </div>
        </div>

        {/* Right Content Area - Overview Dashboard */}
        <div className="flex-1 p-6 md:p-10 bg-white overflow-y-auto">
           <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
              <ActivitySquare className="w-6 h-6 text-slate-400" />
              <h2 className="text-xl font-medium text-slate-900">Overview</h2>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="border border-slate-200 p-6 shadow-sm">
                <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-4">Opportunity Facts</h3>
                <div className="space-y-4">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">Notice ID</div>
                    <div className="text-sm font-mono text-slate-900">{opportunity.noticeId || 'None'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">Created At</div>
                    <div className="text-sm font-mono text-slate-900">{new Date(opportunity.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 p-6 shadow-sm flex flex-col items-center justify-center text-center">
                 <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                    <CheckCircle2 className="w-6 h-6 text-slate-400" />
                 </div>
                 <h3 className="text-sm font-medium text-slate-900 mb-2">Next Step: Deal Intake</h3>
                 <p className="text-xs text-slate-500 mb-6">Extract core deal facts and requirements from solicitation documents.</p>
                 <Link href={`/opportunities/${id}/intake`} className="px-4 py-2 bg-slate-900 text-white text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-800 transition-colors">
                    Start Intake
                 </Link>
              </div>
           </div>
        </div>
      </main>
    </div>
  );
}
