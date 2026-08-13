import { db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

export async function saveArtifact(opportunityId: string, agentId: string, data: any) {
  const sanitizedData = { ...data };
  
  // Recursively remove undefined fields
  function cleanUndefined(obj: any) {
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach(key => {
        if (obj[key] === undefined) {
          delete obj[key];
        } else if (typeof obj[key] === 'object') {
          cleanUndefined(obj[key]);
        }
      });
    }
  }
  
  cleanUndefined(sanitizedData);
  
  await setDoc(doc(db, 'opportunities', opportunityId, 'artifacts', agentId), sanitizedData);
}

export async function getArtifact(opportunityId: string, agentId: string) {
  const docSnap = await getDoc(doc(db, 'opportunities', opportunityId, 'artifacts', agentId));
  if (docSnap.exists()) {
    return docSnap.data();
  }
  return null;
}
