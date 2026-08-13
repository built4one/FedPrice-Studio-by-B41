import { db } from '../firebase';
import { collection, doc, getDocs, getDoc, setDoc, query, where, Timestamp } from 'firebase/firestore';

export interface Opportunity {
  id: string;
  organizationId: string;
  title: string;
  noticeId?: string;
  solicitationNumber?: string;
  agency?: string;
  stage: 'intake' | 'intelligence' | 'pricing' | 'decision' | 'deliverables';
  selectedScenarioId?: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export async function getOpportunitiesForOrg(orgId: string): Promise<Opportunity[]> {
  const q = query(collection(db, 'opportunities'), where('organizationId', '==', orgId), where('status', '==', 'active'));
  const querySnapshot = await getDocs(q);
  const opps: Opportunity[] = [];
  querySnapshot.forEach((doc) => {
    opps.push(doc.data() as Opportunity);
  });
  return opps;
}

export async function getOpportunityById(id: string): Promise<Opportunity | null> {
  const docRef = doc(db, 'opportunities', id);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    return docSnap.data() as Opportunity;
  }
  return null;
}

export async function createOpportunity(opp: Omit<Opportunity, 'createdAt' | 'updatedAt'>): Promise<Opportunity> {
  const newOpp: any = {
    ...opp,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  // Remove undefined fields as Firestore doesn't support them
  Object.keys(newOpp).forEach(key => {
    if (newOpp[key] === undefined) {
      delete newOpp[key];
    }
  });

  await setDoc(doc(db, 'opportunities', newOpp.id), newOpp);
  return newOpp as Opportunity;
}
