export type Goal = 'fat_loss' | 'muscle_gain' | 'energy' | 'sleep';
export type SexAtBirth = 'female' | 'male' | null;
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'high' | null;
export type DietPattern = 'omnivore' | 'vegetarian' | 'vegan' | 'other' | null;
export type SafetyMode = 'general_wellness' | 'caution';
export type ActionKind = 'nutrition' | 'movement' | 'recovery';
export type ActionStatus = 'pending' | 'completed' | 'skipped';

export interface HealthProfile {
  schemaVersion: 1;
  updatedAt: string;
  goal: Goal | null;
  ageBand: '18-24' | '25-34' | '35-44' | '45-54' | '55-64' | '65+' | null;
  sexAtBirth: SexAtBirth;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel;
  trainingDaysPerWeek: number | null;
  dietPattern: DietPattern;
  allergies: string;
  avoidedFoods: string;
  hardHabit: string;
  conditions: string[];
  takesPrescriptionMedicine: boolean | null;
  pregnancyStatus: 'none' | 'pregnant' | 'breastfeeding' | 'unsure' | null;
  injuries: string;
  cloudAiConsent: boolean;
}

export interface DailyCheckIn {
  date: string;
  sleepHours: number | null;
  energy: number | null;
  stress: number | null;
  availableMinutes: number | null;
}

export interface ComputedHealth {
  bmi: number | null;
  bmrKcal: number | null;
  tdeeKcal: number | null;
  calorieTarget: [number, number] | null;
  proteinTargetG: [number, number] | null;
}

export interface SafetyResult {
  mode: SafetyMode;
  flags: string[];
  notices: string[];
}

export interface PlanAction {
  id: string;
  kind: ActionKind;
  title: string;
  why: string;
  how: string;
  evidence: string;
  evidenceRefs: string[];
  alternatives: Array<Pick<PlanAction, 'title' | 'why' | 'how' | 'evidence' | 'evidenceRefs'>>;
  alternativeIndex: number;
  status: ActionStatus;
}

export interface DailyPlan {
  schemaVersion: 1;
  date: string;
  generatedAt: string;
  source: 'rules' | 'ai';
  summary: string;
  confidence: 'low' | 'medium' | 'high';
  dataGap: string | null;
  safety: SafetyResult;
  computed: ComputedHealth;
  actions: PlanAction[];
}

export interface LocalDataExport {
  exportVersion: 1;
  exportedAt: string;
  profile: HealthProfile | null;
  checkIns: DailyCheckIn[];
  plans: DailyPlan[];
}

export const emptyProfile = (): HealthProfile => ({
  schemaVersion: 1,
  updatedAt: new Date().toISOString(),
  goal: null,
  ageBand: null,
  sexAtBirth: null,
  heightCm: null,
  weightKg: null,
  activityLevel: null,
  trainingDaysPerWeek: null,
  dietPattern: null,
  allergies: '',
  avoidedFoods: '',
  hardHabit: '',
  conditions: [],
  takesPrescriptionMedicine: null,
  pregnancyStatus: null,
  injuries: '',
  cloudAiConsent: false,
});
