import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  projectId: "built41os",
  appId: "1:54075778888:web:762cfd3bbd6dce72e9b57d",
  apiKey: "AIzaSyCTJ0Yz3BO2kG170lwi02QM9lwzWxx5ml0",
  authDomain: "built41os.firebaseapp.com",
  storageBucket: "built41os.firebasestorage.app",
  messagingSenderId: "54075778888",
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app, "ai-studio-fedpricestudioby-f8db22a7-0f7e-4414-8145-474cd50a0d0d");

export { app, auth, db };
