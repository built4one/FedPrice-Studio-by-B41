'use client';

import React, { useState } from 'react';
import Link from 'next/link';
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
  ActivitySquare
} from 'lucide-react';
import clsx from 'clsx';

// Type definitions based on Phase requirements
type LayerId = 'deal' | 'competitive' | 'market' | 'incumbent' | 'evidence' | 'ptw';

// Mock Data representing the Agent Layer outputs
const RUN_DATA = {
  id: 'run-w911qx',
  title: 'W911QX-26-R-0012: IT System Modernization',
  agency: 'Army Contracting Command',
  confidence: 'High',
  deal: {
    status: 'complete',
    noticeId: 'W911QX-26-R-0012',
    naics: '541512 - Computer Systems Design Services',
    psc: 'D302',
    setAside: 'None (Full & Open)',
    placeOfPerformance: 'Fort Belvoir, VA',
    evaluationPosture: 'Best Value Tradeoff',
    contractType: 'CPFF / FFP',
    dueDates: 'Q4 FY26',
    lcatsDetected: 14
  },
  competitive: {
    status: 'complete',
    likelyCompetitors: [
      { name: 'Leidos', threat: 'High', marginPressure: 'Low', rationale: 'Strong footprint in AMC portfolio.' },
      { name: 'CACI', threat: 'High', marginPressure: 'Medium', rationale: 'Recent aggressive pricing behavior on CPFF task orders.' },
      { name: 'Peraton', threat: 'Medium', marginPressure: 'High', rationale: 'Integration debt may limit aggressive discounting.' }
    ],
    inferredLogic: 'This is a core tech insertion play. Given the LPTA shift in recent task orders, expect aggressive wrap rates below 1.45 multiplier.'
  },
  market: {
    status: 'complete',
    comparableAwards: 34,
    percentile25: '$84.50',
    percentile50: '$98.20',
    percentile75: '$115.00',
    analystNote: 'Market indicates a tight 25th to 50th percentile banding for Senior Developers. GSA CALC+ shows upper ceiling erosion.'
  },
  incumbent: {
    status: 'needs_review',
    name: 'Booz Allen Hamilton',
    piid: 'GS00Q14OAD108',
    value: '$45,200,000',
    expires: 'Q3 FY27',
    vulnerability: 'Vulnerable',
    rationale: 'Multiple key personnel shifts detected in recent Option Year modifications. Spending burn rate suggests margin pressure on CPFF CLINs. Low risk of continuity lock-in.'
  },
  ptw: {
    status: 'ready',
    conservative: '$52.4M',
    competitive: '$48.1M - $50.3M',
    aggressive: '$46.5M',
    recommendation: '$48.8M',
    confidence: 'High',
    winCondition: 'To win, price near the 35th percentile of historical analogous awards ($48.8M) while neutralizing BAH incumbent continuity via a compelling key-personnel transition plan.',
    risks: [
      'Incumbent may submit a loss-leader bid to retain footprint.',
      'CACI aggressive wrap rate assumptions.',
      'Ambiguity in FTE counts for Year 3.'
    ]
  }
};

export default function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  // Use React hook standard for ID since it could be async conceptually, though local is fine
  const { id } = React.use(params);
  
  const [activeLayer, setActiveLayer] = useState<LayerId>('deal');

  const tabs = [
    { id: 'deal', label: 'Deal Snapshot', icon: Database, status: RUN_DATA.deal.status },
    { id: 'competitive', label: 'Competitive Matrix', icon: Lock, status: RUN_DATA.competitive.status },
    { id: 'market', label: 'Market Benchmarks', icon: Cpu, status: RUN_DATA.market.status },
    { id: 'incumbent', label: 'Incumbent Vulnerability', icon: AlertCircle, status: RUN_DATA.incumbent.status },
    { id: 'evidence', label: 'Evidence Ledger', icon: FileText, status: 'complete' },
    { id: 'ptw', label: 'Executive PTW Brief', icon: ShieldCheck, status: RUN_DATA.ptw.status }
  ] as const;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="text-slate-400 hover:text-white transition-colors flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Exit
          </Link>
          <span className="text-slate-500">|</span>
          <span>Opportunity Run Workspace</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-blue-600/30 text-blue-400 px-2 py-1 rounded-sm flex items-center gap-1.5">
            <ActivitySquare className="w-3 h-3" />
            Confidence: {RUN_DATA.confidence}
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-2">
              <span className="text-slate-900">{RUN_DATA.id}</span>
              <span>/</span>
              <span>{RUN_DATA.agency}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-medium tracking-tight text-slate-900 mb-2">
              {RUN_DATA.title}
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Upload completed. 5 intelligence layers successfully processed. Review evidence and modify assumptions before exporting the final brief.
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <button className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-200 transition-colors">
              Add Evidence
            </button>
            <button className="px-4 py-2 bg-blue-600 text-white text-xs font-mono font-bold uppercase tracking-widest hover:bg-blue-700 transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Export Brief (PDF)
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl mx-auto w-full flex flex-col lg:flex-row items-stretch border-x border-slate-200 bg-white">
        
        {/* Left Sidebar - Layer Navigation */}
        <div className="w-full lg:w-72 border-r border-slate-200 bg-slate-50 flex-shrink-0 flex flex-col">
          <div className="p-4 border-b border-slate-200 text-xs font-mono uppercase tracking-widest font-bold text-slate-400">
            Intelligence Layers
          </div>
          <div className="flex flex-col p-2 gap-1 flex-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeLayer === tab.id;
              
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveLayer(tab.id as LayerId)}
                  className={clsx(
                    "flex items-center gap-3 px-4 py-3 text-left transition-colors font-mono text-xs uppercase tracking-widest border",
                    isActive ? "bg-white border-blue-500 shadow-sm text-blue-700" : "bg-transparent border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  <Icon className={clsx("w-4 h-4", isActive ? "text-blue-600" : "text-slate-400")} />
                  <span className="flex-1 font-bold">{tab.label}</span>
                  
                  {/* Status Indicator */}
                  {tab.status === 'complete' && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                  {tab.status === 'needs_review' && <AlertCircle className="w-3 h-3 text-amber-500" />}
                  {tab.status === 'ready' && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Content Area - Dynamic Layer Rendering */}
        <div className="flex-1 p-6 md:p-10 bg-white overflow-y-auto">
          
          {/* DEAL SNAPSHOT */}
          {activeLayer === 'deal' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200 justify-between">
                 <div className="flex items-center gap-3">
                  <Database className="w-6 h-6 text-slate-400" />
                  <h2 className="text-xl font-medium text-slate-900">Layer 01: Deal Intelligence Summary</h2>
                 </div>
                 {RUN_DATA.deal.status === 'needs_review' && (
                   <div className="bg-amber-100 text-amber-800 text-[10px] font-mono px-3 py-1 uppercase tracking-widest flex items-center gap-1 font-bold">
                     <AlertCircle className="w-3 h-3" /> Needs Manual Validation
                   </div>
                 )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Notice ID</div>
                  <div className="text-sm font-mono text-slate-900 bg-slate-50 p-2 border border-slate-200">{RUN_DATA.deal.noticeId}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Contract Type</div>
                  <div className="text-sm font-mono text-slate-900 bg-slate-50 p-2 border border-slate-200">{RUN_DATA.deal.contractType}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">NAICS</div>
                  <div className="text-sm font-mono text-slate-900 bg-slate-50 p-2 border border-slate-200">{RUN_DATA.deal.naics}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Evaluation Posture</div>
                  <div className="text-sm font-mono text-slate-900 bg-slate-50 p-2 border border-slate-200">{RUN_DATA.deal.evaluationPosture}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Due Dates</div>
                  <div className="text-sm font-mono text-amber-700 bg-amber-50 p-2 border border-amber-200">{RUN_DATA.deal.dueDates}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Labor Categories Detected</div>
                  <div className="text-sm font-mono text-slate-900 bg-slate-50 p-2 border border-slate-200">{RUN_DATA.deal.lcatsDetected} mapped to GSA CALC</div>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-slate-200">
                <button className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors">
                  Edit Extracted Facts
                </button>
                <button className="px-4 py-2 bg-blue-600 text-white text-xs font-mono font-bold uppercase tracking-widest hover:bg-blue-700 transition-colors flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Validate Deal Facts
                </button>
              </div>
            </div>
          )}

          {/* COMPETITIVE MATRIX */}
          {activeLayer === 'competitive' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
                <Lock className="w-6 h-6 text-slate-400" />
                <h2 className="text-xl font-medium text-slate-900">Layer 02: Competitive Landscape Assessment</h2>
              </div>
              
              <div className="mb-8">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">Identified Competitors</div>
                  <button className="text-[10px] font-mono font-bold uppercase tracking-widest text-blue-600 hover:text-blue-800 transition-colors">
                    + Add Competitor Profile
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  {RUN_DATA.competitive.likelyCompetitors.map((comp, i) => (
                    <div key={i} className="border border-slate-200 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-slate-900 uppercase tracking-widest">{comp.name}</span>
                        <div className="flex gap-2">
                          <span className={clsx("text-[10px] font-mono px-2 py-1 uppercase tracking-widest", comp.threat === 'High' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700')}>Threat: {comp.threat}</span>
                          <span className="text-[10px] font-mono px-2 py-1 uppercase tracking-widest bg-slate-100 text-slate-600">Margin Pressure: {comp.marginPressure}</span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-600">{comp.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="bg-slate-50 p-6 border border-slate-200">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-500 uppercase tracking-widest mb-3">
                  <ActivitySquare className="w-4 h-4 text-blue-500" /> Inferred Bidding Logic
                </div>
                <p className="text-sm text-slate-800 leading-relaxed font-serif">
                  &quot;{RUN_DATA.competitive.inferredLogic}&quot;
                </p>
              </div>
            </div>
          )}

          {/* MARKET BENCHMARKS */}
          {activeLayer === 'market' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
                <Cpu className="w-6 h-6 text-slate-400" />
                <h2 className="text-xl font-medium text-slate-900">Layer 03: Market Benchmark View</h2>
              </div>
              
              <div className="grid grid-cols-3 gap-4 mb-8">
                <div className="border border-slate-200 bg-slate-50 p-6 text-center">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-2">25th Percentile</div>
                  <div className="text-2xl font-mono text-slate-900">{RUN_DATA.market.percentile25}</div>
                  <div className="text-xs text-slate-400 mt-1">Aggressive Range</div>
                </div>
                <div className="border border-blue-200 bg-blue-50 p-6 text-center shadow-sm">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-blue-600 font-bold mb-2">50th Percentile (Median)</div>
                  <div className="text-3xl font-bold font-mono text-slate-900">{RUN_DATA.market.percentile50}</div>
                  <div className="text-xs text-blue-500 mt-1">Competitive Target</div>
                </div>
                <div className="border border-slate-200 bg-slate-50 p-6 text-center">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-2">75th Percentile</div>
                  <div className="text-2xl font-mono text-slate-900">{RUN_DATA.market.percentile75}</div>
                  <div className="text-xs text-slate-400 mt-1">Conservative Range</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 border border-blue-200 bg-blue-50/50">
                <FileText className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <div className="text-xs font-mono font-bold text-slate-900 uppercase tracking-widest mb-1">Benchmark Analyst Note</div>
                  <p className="text-sm text-slate-700">{RUN_DATA.market.analystNote}</p>
                </div>
              </div>
            </div>
          )}

          {/* INCUMBENT VULNERABILITY */}
          {activeLayer === 'incumbent' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200 justify-between">
                 <div className="flex items-center gap-3">
                  <AlertCircle className="w-6 h-6 text-slate-400" />
                  <h2 className="text-xl font-medium text-slate-900">Layer 04: Incumbent Assessment</h2>
                 </div>
                 <div className="bg-amber-100 text-amber-800 text-[10px] font-mono px-3 py-1 uppercase tracking-widest flex items-center gap-1 font-bold">
                   <AlertCircle className="w-3 h-3" /> Needs Manual Review
                 </div>
              </div>
              
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="border border-slate-200 p-6 shadow-sm">
                  <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-4">Entity Details</div>
                  <div className="mb-4">
                    <span className="text-[10px] text-slate-500 uppercase block mb-1 block">Incumbent</span>
                    <span className="font-bold text-lg">{RUN_DATA.incumbent.name}</span>
                  </div>
                  <div className="mb-4">
                    <span className="text-[10px] text-slate-500 uppercase block mb-1 block">Contract PIID</span>
                    <span className="font-mono text-sm bg-slate-100 px-2 py-1">{RUN_DATA.incumbent.piid}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 mt-4">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase block mb-1 block">Obligated Value</span>
                      <span className="font-mono text-sm">{RUN_DATA.incumbent.value}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase block mb-1 block">Expiration</span>
                      <span className="font-mono text-sm text-red-600 font-bold">{RUN_DATA.incumbent.expires}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex flex-col gap-4">
                  <div className="border border-red-200 bg-red-50 p-6 flex-1 shadow-sm">
                    <div className="text-[10px] uppercase tracking-widest text-red-600 font-bold mb-2">Vulnerability Classification</div>
                    <div className="text-2xl font-bold text-slate-900 uppercase tracking-widest mb-4">
                      {RUN_DATA.incumbent.vulnerability}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed font-serif">
                      &quot;{RUN_DATA.incumbent.rationale}&quot;
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-slate-200">
                <button className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-mono font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors">
                  Override Classification
                </button>
                <button className="px-4 py-2 bg-blue-600 text-white text-xs font-mono font-bold uppercase tracking-widest hover:bg-blue-700 transition-colors">
                  Confirm Findings
                </button>
              </div>

            </div>
          )}

          {/* EVIDENCE LEDGER */}
          {activeLayer === 'evidence' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
                <FileText className="w-6 h-6 text-slate-400" />
                <h2 className="text-xl font-medium text-slate-900">Evidence Ledger</h2>
              </div>
              
              <div className="mb-6">
                <p className="text-sm text-slate-600">
                  This ledger tracks all source citations, confirmed facts, estimated public figures, and inferred conclusions used by the intelligence agents to formulate the final recommendation.
                </p>
              </div>

              <div className="space-y-4">
                <div className="border border-slate-200 p-4 shadow-sm relative pl-12 bg-white">
                  <div className="absolute left-0 top-0 bottom-0 w-8 bg-emerald-500/10 border-r border-slate-200 flex items-center justify-center">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 [writing-mode:vertical-lr] tracking-widest">Fact</span>
                  </div>
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-bold text-sm text-slate-900 font-mono">Evaluation Posture</h4>
                    <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 font-mono border border-slate-200">Confidence: High</span>
                  </div>
                  <p className="text-sm text-slate-700 mb-2">The evaluation explicitly prioritizes technical approach over price.</p>
                  <div className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Source: Solicitation_W911QX-26-R-0012.pdf - Page 42 (Section M)</div>
                </div>

                <div className="border border-slate-200 p-4 shadow-sm relative pl-12 bg-white">
                  <div className="absolute left-0 top-0 bottom-0 w-8 bg-blue-500/10 border-r border-slate-200 flex items-center justify-center">
                    <span className="text-[10px] uppercase font-bold text-blue-700 [writing-mode:vertical-lr] tracking-widest">Estimate</span>
                  </div>
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-bold text-sm text-slate-900 font-mono">Senior Developer Median Rate</h4>
                    <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 font-mono border border-slate-200">Confidence: Medium</span>
                  </div>
                  <p className="text-sm text-slate-700 mb-2">Analogous awards indicate a fully burdened rate of ~$98.20.</p>
                  <div className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Source: GSA CALC+ / Public Award History</div>
                </div>

                <div className="border border-slate-200 p-4 shadow-sm relative pl-12 bg-white">
                  <div className="absolute left-0 top-0 bottom-0 w-8 bg-purple-500/10 border-r border-slate-200 flex items-center justify-center">
                    <span className="text-[10px] uppercase font-bold text-purple-700 [writing-mode:vertical-lr] tracking-widest">Inference</span>
                  </div>
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-bold text-sm text-slate-900 font-mono">CACI Bidding Behavior</h4>
                    <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 font-mono border border-slate-200">Confidence: Low</span>
                  </div>
                  <p className="text-sm text-slate-700 mb-2">CACI is likely to bid aggressively due to recent loss-leader positioning on similar CPFF contracts within the AMC portfolio.</p>
                  <div className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Source: Proprietary Analyst Model / FOIA Debriefs</div>
                </div>
              </div>
            </div>
          )}

          {/* PTW RECOMMENDATION */}
          {activeLayer === 'ptw' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
               <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
                <ShieldCheck className="w-8 h-8 text-blue-600" />
                <h2 className="text-2xl font-medium text-slate-900 tracking-tight">Layer 05: Executive PTW Brief</h2>
              </div>
              
              {/* Target Range */}
              <div className="bg-slate-900 text-white p-8 shadow-xl mb-8">
                <div className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest mb-6">Price-to-Win Target Range</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="border-l border-slate-800 pl-4">
                    <div className="text-[10px] uppercase text-slate-500 mb-1">Conservative Base</div>
                    <div className="text-2xl font-mono">{RUN_DATA.ptw.conservative}</div>
                  </div>
                  <div className="border-l-2 border-blue-500 pl-4">
                    <div className="text-[10px] uppercase text-blue-400 font-bold mb-1 tracking-widest">Recommended Strike Zone</div>
                    <div className="text-4xl font-bold font-mono text-white tracking-tight">{RUN_DATA.ptw.competitive}</div>
                  </div>
                  <div className="border-l border-slate-800 pl-4">
                    <div className="text-[10px] uppercase text-slate-500 mb-1">Aggressive Floor</div>
                    <div className="text-2xl font-mono">{RUN_DATA.ptw.aggressive}</div>
                  </div>
                </div>
              </div>

              {/* Win Condition */}
              <div className="mb-8 p-6 border border-slate-200 bg-slate-50">
                <div className="text-xs font-mono font-bold text-slate-500 uppercase tracking-widest mb-3 border-b border-slate-200 pb-2">Strategic Win Condition</div>
                <p className="text-base text-slate-900 leading-relaxed font-serif">
                  {RUN_DATA.ptw.winCondition}
                </p>
              </div>

              {/* Risks */}
              <div>
                <div className="text-xs font-mono font-bold text-slate-500 uppercase tracking-widest mb-4">Identified Bidding Risks</div>
                <ul className="space-y-3">
                  {RUN_DATA.ptw.risks.map((risk, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-slate-700 bg-white border border-slate-200 p-3 shadow-sm">
                      <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
                      <span className="mt-0.5">{risk}</span>
                    </li>
                  ))}
                </ul>
              </div>

            </div>
          )}

        </div>
      </main>
    </div>
  );
}
