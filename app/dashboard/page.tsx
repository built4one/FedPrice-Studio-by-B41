'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { 
  FolderKanban, 
  Plus, 
  ArrowRight,
  Clock,
  LogOut,
  FolderOpen
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import { getOpportunitiesForOrg, Opportunity, createOpportunity } from '@/lib/repositories/opportunities';

export default function DashboardPage() {
  const { user, organizationId, logOut, loading } = useAuth();
  const router = useRouter();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  useEffect(() => {
    async function loadData() {
      if (organizationId) {
        try {
          const opps = await getOpportunitiesForOrg(organizationId);
          setOpportunities(opps);
        } catch (e) {
          console.error(e);
        }
      }
      setDataLoading(false);
    }
    loadData();
  }, [organizationId]);

  if (loading || dataLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-mono text-sm">Loading Portfolio...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      
      {/* Navigation */}
      <nav className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-slate-800 flex items-center justify-center font-bold text-white uppercase text-xs shadow-sm">
              FPS
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm tracking-tight text-slate-900 font-bold">Federal Pricing Studio</span>
              <span className="font-mono text-[9px] tracking-widest text-slate-500 uppercase">by B41</span>
            </div>
          </Link>
          <div className="flex items-center gap-4">
             <div className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400">
               {user?.displayName || user?.email}
             </div>
             <button onClick={() => {logOut(); router.push('/')}} className="text-slate-400 hover:text-slate-700">
               <LogOut className="w-4 h-4" />
             </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-12">
          <div>
            <h1 className="text-3xl font-medium tracking-tight text-slate-900 flex items-center gap-3">
              <FolderKanban className="w-8 h-8 text-slate-700" />
              Opportunity Portfolio
            </h1>
            <p className="text-sm text-slate-500 mt-2">Manage your active pursuits and price-to-win workspaces.</p>
          </div>
          
          <Link 
            href="/opportunities/new" 
            className="inline-flex items-center justify-center px-6 py-3 bg-slate-900 text-white font-mono text-sm tracking-widest uppercase hover:bg-slate-800 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Opportunity
          </Link>
        </div>

        {/* Opportunities List */}
        <div className="bg-white border border-slate-200 shadow-sm">
          <div className="grid grid-cols-12 gap-4 p-4 border-b border-slate-200 bg-slate-50 text-[10px] uppercase font-mono font-bold text-slate-500 tracking-widest">
            <div className="col-span-5">Opportunity</div>
            <div className="col-span-3">Agency</div>
            <div className="col-span-3">Stage</div>
            <div className="col-span-1 text-right">Action</div>
          </div>

          <div className="divide-y divide-slate-100">
            {opportunities.length === 0 ? (
              <div className="p-12 flex flex-col items-center justify-center text-center">
                 <FolderOpen className="w-12 h-12 text-slate-300 mb-4" />
                 <h3 className="text-lg font-medium text-slate-900">No active opportunities</h3>
                 <p className="text-sm text-slate-500 mt-2 mb-6">Start with a SAM.gov Notice ID, upload a solicitation, or create a blank opportunity.</p>
                 <Link href="/opportunities/new" className="px-6 py-2 border border-slate-300 text-sm font-mono uppercase tracking-widest hover:bg-slate-50">Create Opportunity</Link>
                 
                 <div className="mt-8 pt-8 border-t border-slate-100 w-full max-w-sm">
                    <p className="text-xs text-slate-400 mb-3 uppercase tracking-widest font-mono">Or load demo</p>
                    <button onClick={async () => {
                      setDataLoading(true);
                      try {
                        const opp = await createOpportunity({
                           id: 'demo-' + Math.random().toString(36).substr(2, 9),
                           organizationId: organizationId || 'demo-org',
                           title: 'W911QX-26-R-0012: IT System Modernization',
                           noticeId: 'W911QX-26-R-0012',
                           agency: 'Army Contracting Command',
                           stage: 'pricing',
                           status: 'active'
                        });
                        router.push(`/opportunities/${opp.id}/overview`);
                      } catch (e) {
                        console.error(e);
                        setDataLoading(false);
                      }
                    }} className="text-sm text-blue-600 hover:underline">Explore Demonstration Opportunity</button>
                 </div>
              </div>
            ) : (
              opportunities.map((run) => (
                <div key={run.id} className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50 transition-colors group cursor-pointer" onClick={() => router.push(`/opportunities/${run.id}/overview`)}>
                  <div className="col-span-5 flex flex-col">
                    <span className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{run.title}</span>
                    <span className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                      {run.noticeId && `Notice: ${run.noticeId} | `} 
                      <Clock className="w-3 h-3" /> {new Date(run.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  
                  <div className="col-span-3 text-sm text-slate-600">
                    {run.agency || 'Not specified'}
                  </div>
                  
                  <div className="col-span-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] uppercase tracking-widest font-mono font-bold bg-slate-100 text-slate-700">
                      {run.stage}
                    </span>
                  </div>

                  <div className="col-span-1 text-right">
                    <Link href={`/opportunities/${run.id}/overview`} className="inline-flex p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" onClick={(e) => e.stopPropagation()}>
                      <ArrowRight className="w-5 h-5" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </main>
    </div>
  );
}
