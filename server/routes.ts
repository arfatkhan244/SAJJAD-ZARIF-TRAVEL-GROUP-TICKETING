import express from 'express';
import fs from 'fs';
import path from 'path';

const router = express.Router();

function readFirebaseMetadata() {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch {
    // Fallback to environment variables
  }
  return {};
}

router.get('/system/time', (_req, res) => {
  res.json({ serverNow: new Date().toISOString() });
});

router.get('/system/info', (_req, res) => {
  const cfg = readFirebaseMetadata();
  res.json({
    mode: 'firebase',
    serverNow: new Date().toISOString(),
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || cfg.projectId || null,
    firestoreDatabaseId:
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId || '(default)',
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || cfg.storageBucket || null,
  });
});

export default router;
