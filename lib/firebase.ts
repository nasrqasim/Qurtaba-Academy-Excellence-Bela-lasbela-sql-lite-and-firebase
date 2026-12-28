import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const FIRESTORE_COLLECTIONS: Record<string, string> = {
  users: 'qurtaba_users',
  students: 'qurtaba_students',
  admissions: 'qurtaba_admissions',
  staff: 'qurtaba_staff',
  classes: 'qurtaba_classes',
  subjects: 'qurtaba_subjects',
  attendance: 'qurtaba_attendance',
  fees: 'qurtaba_fees',
  exams: 'qurtaba_exams',
  results: 'qurtaba_results',
  assignments: 'qurtaba_assignments',
  timetable: 'qurtaba_timetable',
  payroll: 'qurtaba_payroll',
  expenses: 'qurtaba_expenses',
  programs: 'qurtaba_programs',
  facilities: 'qurtaba_facilities',
  activities: 'qurtaba_activities',
  achievements: 'qurtaba_achievements',
  notifications: 'qurtaba_notifications',
  contact_messages: 'qurtaba_contact_messages',
  role_permissions: 'qurtaba_role_permissions',
  system_settings: 'qurtaba_system_settings',
};

export interface FirebaseConfigStatus {
  configured: boolean;
  missingKeys: string[];
  projectId: string | null;
}

const REQUIRED_ENV_KEYS = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID',
] as const;

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const missingKeys = REQUIRED_ENV_KEYS.filter((k) => !process.env[k] || !String(process.env[k]).trim());
  return {
    configured: missingKeys.length === 0,
    missingKeys: [...missingKeys],
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigStatus().configured;
}

let cachedApp: FirebaseApp | null = null;
let cachedFirestore: Firestore | null = null;

export function getFirestoreClient(): Firestore | null {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (cachedFirestore) return cachedFirestore;

  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
  };

  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  cachedFirestore = getFirestore(cachedApp);
  return cachedFirestore;
}
