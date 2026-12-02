import {STORAGE_KEY, freshState, validateState} from './progress.js';
import {READING_KEY, SESSION_KEY} from './session.js';

export const RECOVERY_KEY = 'type-dojo-recovery-v1';
export const ERA_TRAINER_KEY = 'type-dojo-era-trainer-v1';
const RESET_BACKUP_KEY = 'type-dojo-reset-backup-v1';

// Never replace an unreadable save until its exact bytes have a durable copy.
export function loadProgress(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return freshState();
  try { return validateState(JSON.parse(raw)); }
  catch {
    const backups = JSON.parse(storage.getItem(RECOVERY_KEY) || '[]');
    if (!Array.isArray(backups) || backups.some(b => typeof b.raw !== 'string')) {
      throw new Error('The recovery archive could not be read.');
    }
    if (!backups.some(b => b.raw === raw)) {
      backups.push({at: Date.now(), raw});
      const archive = JSON.stringify(backups);
      storage.setItem(RECOVERY_KEY, archive);
      if (storage.getItem(RECOVERY_KEY) !== archive) throw new Error('Recovery copy was not saved.');
    }
    return freshState();
  }
}

export function saveProgress(storage, state) {
  // This also protects against a corrupt save arriving from another tab.
  loadProgress(storage);
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function saveCheckpoint(progressStorage, tabStorage, restored) {
  const {state, session, lessonId} = restored;
  const progressBytes = JSON.stringify(state);
  // Budget any recovery copy while the old reset backup is still present.
  loadProgress(progressStorage);
  // The snapshot validator only supplies a reading bookmark for a course or reference page.
  const reading = !session && lessonId ? {era:state.era, lesson:lessonId} : null;
  const changes = [
    {storage:tabStorage, key:SESSION_KEY, value:session ? JSON.stringify(session) : null},
    {storage:tabStorage, key:READING_KEY, value:reading ? JSON.stringify(reading) : null}
  ];
  const full = restored.version === 2;
  if (full) {
    changes.push({storage:tabStorage, key:ERA_TRAINER_KEY, value:restored.eraTrainer ? JSON.stringify(restored.eraTrainer) : null});
    changes.push({storage:progressStorage, key:RESET_BACKUP_KEY, value:null});
  }
  for (const change of changes) change.before = change.storage.getItem(change.key);
  const writes = changes.filter(change => change.value !== null);
  const removals = changes.filter(change => change.value === null && change.before !== null);
  const applied = [];
  // A browser can allow removals while denying all writes. Confirm we can put
  // back an old entry before clearing it in a multi-store restore.
  if (full) {
    for (const {storage, key, before} of removals) storage.setItem(key, before);
  }
  try {
    for (const change of writes) {
      change.storage.setItem(change.key, change.value);
      if (change.value !== change.before) applied.push(change);
    }
    for (const change of removals) {
      change.storage.removeItem(change.key);
      applied.push(change);
    }
    progressStorage.setItem(STORAGE_KEY, progressBytes);
  } catch (error) {
    // Revisit each successful intermediate size in reverse, including near quota.
    for (const {storage, key, before} of applied.reverse()) {
      if (before === null) storage.removeItem(key);
      else storage.setItem(key, before);
    }
    throw error;
  }
}

export function recoveryFiles(storage) {
  try {
    const backups = JSON.parse(storage.getItem(RECOVERY_KEY) || '[]');
    return Array.isArray(backups) ? backups.filter(b => typeof b.raw === 'string') : [];
  } catch { return []; }
}
