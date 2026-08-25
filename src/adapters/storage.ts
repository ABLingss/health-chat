import { openDB, type DBSchema } from 'idb';
import type { DailyCheckIn, DailyPlan, HealthProfile, LocalDataExport } from '../domain/types';

interface HealthChatDb extends DBSchema {
  profile: { key: 'current'; value: HealthProfile };
  checkIns: { key: string; value: DailyCheckIn };
  plans: { key: string; value: DailyPlan };
}

const database = openDB<HealthChatDb>('health-chat-local', 1, {
  upgrade(db) {
    db.createObjectStore('profile');
    db.createObjectStore('checkIns', { keyPath: 'date' });
    db.createObjectStore('plans', { keyPath: 'date' });
  },
});

export const storage = {
  async getProfile() { return (await database).get('profile', 'current'); },
  async saveProfile(profile: HealthProfile) { await (await database).put('profile', profile, 'current'); },
  async getCheckIn(date: string) { return (await database).get('checkIns', date); },
  async saveCheckIn(checkIn: DailyCheckIn) { await (await database).put('checkIns', checkIn); },
  async getPlan(date: string) { return (await database).get('plans', date); },
  async savePlan(plan: DailyPlan) { await (await database).put('plans', plan); },
  async exportAll(): Promise<LocalDataExport> {
    const db = await database;
    return {
      exportVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: (await db.get('profile', 'current')) ?? null,
      checkIns: await db.getAll('checkIns'),
      plans: await db.getAll('plans'),
    };
  },
  async clearAll() {
    const db = await database;
    const tx = db.transaction(['profile', 'checkIns', 'plans'], 'readwrite');
    await Promise.all([tx.objectStore('profile').clear(), tx.objectStore('checkIns').clear(), tx.objectStore('plans').clear(), tx.done]);
  },
};
