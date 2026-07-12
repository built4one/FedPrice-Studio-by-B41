'use client';

import React from 'react';
import Link from 'next/link';
import { 
  FolderKanban, 
  Plus, 
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

// Mock data to pre-populate the dashboard
const RUNS = [
  {
    id: 'run-w911qx',
    name: 'W911QX-26-R-0012',
    agency: 'Army Contracting Command',
    status: 'Ready for Review',
    confidence: 'High',
    date: '10 mins ago'
  },
  {
    id: 'run-nng15sc',
    name: 'SEWP VI - Core IT',
    agency: 'NASA',
    status: 'Processing',
    confidence: 'Calculating',
    date: '2 hrs ago'
  },
  {
    id: 'run-hc1047',
    name: 'DISA ENCORE III',
    agency: 'DISA',
    status: 'Needs Input',
    confidence: 'Low',
    date: '1 day ago'
  }
];

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      
      {/* Navigation */}
      <nav className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center font-bold text-white uppercase text-xs shadow-sm">
              PTW
            </div>
            <span className="font-mono text-xs tracking-tighter text-slate-600 uppercase font-bold">Intelligence Suite</span>
          </Link>
          <div className="flex items-center gap-4">
             <div className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400">
               J. Doe
             </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-12">
          <div>
            <h1 className="text-3xl font-medium tracking-tight text-slate-900 flex items-center gap-3">
              <FolderKanban className="w-8 h-8 text-blue-600" />
              Opportunity Runs
            </h1>
            <p className="text-sm text-slate-500 mt-2">Manage your active bid intelligence workspaces.</p>
          </div>
          
          <Link 
            href="/run/new" 
            className="inline-flex items-center justify-center px-6 py-3 bg-blue-600 text-white font-mono text-sm tracking-widest uppercase hover:bg-blue-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Run
          </Link>
        </div>

        {/* Existing Runs List */}
        <div className="bg-white border border-slate-200 shadow-sm">
          <div className="grid grid-cols-12 gap-4 p-4 border-b border-slate-200 bg-slate-50 text-[10px] uppercase font-mono font-bold text-slate-500 tracking-widest">
            <div className="col-span-4">Solicitation</div>
            <div className="col-span-3">Agency</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Confidence</div>
            <div className="col-span-1 text-right">Action</div>
          </div>

          <div className="divide-y divide-slate-100">
            {RUNS.map((run) => (
              <div key={run.id} className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50 transition-colors group cursor-pointer">
                <div className="col-span-4 flex flex-col pointer-events-none">
                  <span className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{run.name}</span>
                  <span className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3" /> {run.date}
                  </span>
                </div>
                
                <div className="col-span-3 text-sm text-slate-600 pointer-events-none">
                  {run.agency}
                </div>
                
                <div className="col-span-2 pointer-events-none">
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10px] uppercase tracking-widest font-mono font-bold ${
                    run.status === 'Ready for Review' ? 'bg-emerald-100 text-emerald-700' :
                    run.status === 'Processing' ? 'bg-amber-100 text-amber-700' :
                    'bg-slate-100 text-slate-700'
                  }`}>
                    {run.status === 'Ready for Review' && <CheckCircle2 className="w-3 h-3" />}
                    {run.status === 'Processing' && <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />}
                    {run.status === 'Needs Input' && <AlertCircle className="w-3 h-3" />}
                    {run.status}
                  </span>
                </div>

                <div className="col-span-2 text-xs font-mono pointer-events-none">
                  {run.confidence}
                </div>

                <div className="col-span-1 text-right">
                  <Link href={`/run/${run.id}`} className="inline-flex p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors">
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

      </main>
    </div>
  );
}
