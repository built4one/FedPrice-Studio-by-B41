'use client';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  organizationId: string | null;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signInWithGoogle: async () => {},
  logOut: async () => {},
  organizationId: null,
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [organizationId, setOrganizationId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          // Ensure user has a profile and an org
          const userRef = doc(db, 'users', currentUser.uid);
          const userDoc = await getDoc(userRef);
          
          let currentOrgId = null;
          if (!userDoc.exists()) {
            // Auto-create an org for the user in this demo
            const newOrgId = 'org_' + currentUser.uid;
            await setDoc(doc(db, 'organizations', newOrgId), {
               id: newOrgId,
               name: currentUser.displayName ? `${currentUser.displayName}'s Org` : 'My Organization',
               createdAt: new Date().toISOString(),
               createdBy: currentUser.uid,
            });
            
            await setDoc(userRef, {
               uid: currentUser.uid,
               email: currentUser.email,
               name: currentUser.displayName,
               organizationId: newOrgId
            });
            currentOrgId = newOrgId;
          } else {
            currentOrgId = userDoc.data().organizationId;
          }
          setOrganizationId(currentOrgId);
        } catch (e) {
          console.error("Firebase auth/firestore error (possibly offline):", e);
          // Still allow them to see the app, but they might not have an orgId
          setOrganizationId(null);
        }
      } else {
        setOrganizationId(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const logOut = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signInWithGoogle, logOut, organizationId }}>
      {children}
    </AuthContext.Provider>
  );
}
