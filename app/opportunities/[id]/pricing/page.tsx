'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  ArrowLeft, 
  TerminalSquare,
  Calculator,
  Plus
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { getOpportunityById, Opportunity } from '@/lib/repositories/opportunities';
import { calculateScenario, LaborLineInput, NonLaborLineInput, IndirectPool, FeePolicy } from '@/lib/calculations/pricing-engine';

const DEFAULT_POOLS: IndirectPool[] = [
  { id: 'fringe', name: 'Fringe', percentage: 0.35, allocationBase: 'direct_labor', applicationOrder: 1 },
  { id: 'overhead', name: 'Overhead', percentage: 0.40, allocationBase: 'direct_labor_fringe', applicationOrder: 2 },
  { id: 'ga', name: 'G&A', percentage: 0.12, allocationBase: 'total_cost_input', applicationOrder: 3 },
];

const DEFAULT_LABOR: LaborLineInput[] = [
  { id: 'l1', category: 'Project Manager', baseCostRate: 65, fteCount: 1, annualHours: 1920, escalation: 0.03, poolAssignments: [] },
  { id: 'l2', category: 'Senior Developer', baseCostRate: 55, fteCount: 3, annualHours: 1920, escalation: 0.03, poolAssignments: [] },
  { id: 'l3', category: 'QA Engineer', baseCostRate: 40, fteCount: 1.5, annualHours: 1920, escalation: 0.03, poolAssignments: [] },
];

export default function PricingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const { user, loading } = useAuth();
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);

  const [laborLines, setLaborLines] = useState(DEFAULT_LABOR);
  const [pools, setPools] = useState(DEFAULT_POOLS);
  const [feePolicy, setFeePolicy] = useState<FeePolicy>({ methodology: 'markup_on_cost', percentage: 0.08 });

  useEffect(() => {
    if (!loading && !user) router.push('/');
  }, [user, loading, router]);

  useEffect(() => {
    async function loadOpp() {
      const opp = await getOpportunityById(id);
      if (opp) setOpportunity(opp);
      else router.push('/dashboard');
    }
    if (id) loadOpp();
  }, [id, router]);

  if (loading || !opportunity) return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-mono text-sm">Loading Pricing Engine...</div>;

  const result = calculateScenario(laborLines, [], pools, feePolicy);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-4">
          <Link href={`/opportunities/${id}/overview`} className="text-slate-400 hover:text-white transition-colors flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Workspace
          </Link>
          <span className="text-slate-700">|</span>
          <span className="text-slate-300">Deterministic Pricing Engine</span>
        </div>
      </div>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10">
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
           <TerminalSquare className="w-6 h-6 text-slate-400" />
           <h1 className="text-2xl font-medium text-slate-900 tracking-tight">Price Modeling</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          <div className="col-span-1 lg:col-span-2 space-y-8">
            <div className="bg-white border border-slate-200 shadow-sm p-6">
               <div className="flex items-center justify-between mb-6">
                 <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-slate-500">Direct Labor Input</h2>
                 <button className="text-xs font-mono uppercase text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1">
                   <Plus className="w-3 h-3" /> Add Category
                 </button>
               </div>
               
               <div className="space-y-4">
                 {laborLines.map(line => (
                   <div key={line.id} className="grid grid-cols-12 gap-4 items-center bg-slate-50 p-4 border border-slate-100">
                      <div className="col-span-5">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Category</div>
                         <div className="text-sm font-bold">{line.category}</div>
                      </div>
                      <div className="col-span-2 text-right">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Base Rate</div>
                         <div className="text-sm font-mono">${line.baseCostRate.toFixed(2)}</div>
                      </div>
                      <div className="col-span-2 text-right">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">FTEs</div>
                         <div className="text-sm font-mono">{line.fteCount}</div>
                      </div>
                      <div className="col-span-3 text-right">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Total Direct</div>
                         <div className="text-sm font-mono font-bold">${(line.baseCostRate * line.fteCount * line.annualHours).toLocaleString()}</div>
                      </div>
                   </div>
                 ))}
               </div>
            </div>

            <div className="bg-white border border-slate-200 shadow-sm p-6">
               <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-slate-500 mb-6">Indirect Pool Structure</h2>
               
               <div className="space-y-4">
                 {pools.map(pool => (
                   <div key={pool.id} className="grid grid-cols-12 gap-4 items-center bg-slate-50 p-4 border border-slate-100">
                      <div className="col-span-4">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Pool</div>
                         <div className="text-sm font-bold">{pool.name}</div>
                      </div>
                      <div className="col-span-4">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Allocation Base</div>
                         <div className="text-[10px] font-mono text-slate-500 uppercase">{pool.allocationBase.replace(/_/g, ' ')}</div>
                      </div>
                      <div className="col-span-4 text-right">
                         <div className="text-[10px] uppercase font-mono text-slate-400 font-bold mb-1">Rate</div>
                         <div className="text-sm font-mono font-bold text-slate-900">{(pool.percentage * 100).toFixed(2)}%</div>
                      </div>
                   </div>
                 ))}
               </div>
            </div>
          </div>

          <div className="col-span-1 lg:col-span-1">
             <div className="bg-slate-900 text-white p-6 shadow-xl sticky top-6">
                <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-5 h-5 text-blue-500" />
                    <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-slate-300">Waterfall Math</h2>
                  </div>
                </div>

                <div className="space-y-4 font-mono text-sm mb-8">
                   <div className="flex justify-between items-center text-slate-400">
                      <span>Total Direct Labor:</span>
                      <span>${result.totalDirectLabor.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                   </div>
                   
                   {pools.map(pool => (
                     <div key={pool.id} className="flex justify-between items-center text-slate-400 pl-4 border-l border-slate-700">
                        <span>+ {pool.name} ({(pool.percentage * 100)}%):</span>
                        <span>${result.indirectCosts[pool.id].toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                     </div>
                   ))}

                   <div className="flex justify-between items-center font-bold text-slate-200 pt-4 border-t border-slate-700">
                      <span>Total Cost:</span>
                      <span>${result.totalCost.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                   </div>

                   <div className="flex justify-between items-center text-blue-400 pl-4 border-l border-blue-900/50">
                      <span>+ Fee ({(feePolicy.percentage * 100)}%):</span>
                      <span>${result.feeAmount.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                   </div>

                   <div className="flex justify-between items-center text-xl font-bold text-white pt-4 border-t border-slate-700 mt-4">
                      <span>Sell Price:</span>
                      <span className="tracking-tighter">${result.proposedPrice.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                   </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-8 pt-6 border-t border-slate-800">
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 mb-1">Cost Wrap</div>
                    <div className="text-lg font-mono text-slate-300">{result.costWrap.toFixed(4)}x</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500 mb-1">Sell Wrap</div>
                    <div className="text-lg font-mono text-blue-400 font-bold">{result.sellWrap.toFixed(4)}x</div>
                  </div>
                </div>
             </div>
          </div>
        </div>
      </main>
    </div>
  );
}
