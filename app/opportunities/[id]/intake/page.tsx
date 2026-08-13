'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Database, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { getOpportunityById, Opportunity } from '@/lib/repositories/opportunities';
import { getArtifact } from '@/lib/repositories/artifacts';
import { BaseAgentArtifact } from '@/lib/schema';

export default function IntakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const { user, loading } = useAuth();
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);
  const [artifact, setArtifact] = useState<BaseAgentArtifact | null>(null);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  useEffect(() => {
    async function loadData() {
      try {
        const [opp, art] = await Promise.all([
          getOpportunityById(id),
          getArtifact(id, 'agent-1')
        ]);
        
        if (opp) setOpportunity(opp);
        if (art) setArtifact(art as BaseAgentArtifact);
      } catch (e) {
        console.error(e);
      } finally {
        setDataLoading(false);
      }
    }
    if (id) {
      loadData();
    }
  }, [id]);

  if (loading || dataLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center font-mono text-sm">Loading Intake Data...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between text-xs font-mono uppercase tracking-widest">
        <div className="flex items-center gap-4">
          <Link href={`/opportunities/${id}/overview`} className="text-slate-400 hover:text-white transition-colors flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Overview
          </Link>
          <span className="text-slate-700">|</span>
          <span className="text-slate-300">Intake Analysis</span>
        </div>
      </div>

      <main className="flex-1 max-w-4xl mx-auto w-full p-6 md:p-10">
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-200">
          <Database className="w-6 h-6 text-slate-400" />
          <h2 className="text-xl font-medium text-slate-900">Intake Analysis Result</h2>
        </div>

        {artifact ? (
          <div className="bg-white border border-slate-200 p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <h3 className="font-bold text-slate-900">{artifact.agentName || 'Analysis Complete'}</h3>
            </div>
            
            <div className="space-y-6 text-sm">
              <div>
                <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-2">Summary</h4>
                <p className="text-slate-700 leading-relaxed">{artifact.summary}</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(artifact as any).agency && (
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-1">Agency</h4>
                    <p className="font-medium text-slate-900">{(artifact as any).agency}</p>
                  </div>
                )}
                {(artifact as any).contractType && (
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-1">Contract Type</h4>
                    <p className="font-medium text-slate-900">{(artifact as any).contractType}</p>
                  </div>
                )}
                {(artifact as any).evaluationPosture && (
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-1">Evaluation</h4>
                    <p className="font-medium text-slate-900">{(artifact as any).evaluationPosture}</p>
                  </div>
                )}
                {(artifact as any).dueDates && (
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-1">Due Date</h4>
                    <p className="font-medium text-slate-900">{(artifact as any).dueDates}</p>
                  </div>
                )}
              </div>
              
              <div className="mt-8 pt-6 border-t border-slate-100">
                <h4 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-4">Raw Extracted Data</h4>
                <pre className="bg-slate-50 p-4 border border-slate-200 text-[10px] md:text-xs overflow-x-auto text-slate-600 font-mono">
                  {JSON.stringify(artifact, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 p-8 shadow-sm text-center">
            <p className="text-slate-500 mb-4">No analysis artifact found for this opportunity.</p>
            <p className="text-xs text-slate-400 font-mono">You may need to upload the RFP again or run the intake agent.</p>
          </div>
        )}
      </main>
    </div>
  );
}
