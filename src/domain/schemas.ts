import * as v from 'valibot';

const nullableNumber = (min: number, max: number) => v.nullable(v.pipe(v.number(), v.finite(), v.minValue(min), v.maxValue(max)));
const shortText = v.pipe(v.string(), v.maxLength(240));

export const healthProfileSchema = v.strictObject({
  schemaVersion: v.literal(1),
  updatedAt: v.string(),
  goal: v.nullable(v.picklist(['fat_loss', 'muscle_gain', 'energy', 'sleep'])),
  ageBand: v.nullable(v.picklist(['18-24', '25-34', '35-44', '45-54', '55-64', '65+'])),
  sexAtBirth: v.nullable(v.picklist(['female', 'male'])),
  heightCm: nullableNumber(100, 230),
  weightKg: nullableNumber(30, 300),
  activityLevel: v.nullable(v.picklist(['sedentary', 'light', 'moderate', 'high'])),
  trainingDaysPerWeek: nullableNumber(0, 14),
  dietPattern: v.nullable(v.picklist(['omnivore', 'vegetarian', 'vegan', 'other'])),
  allergies: shortText,
  avoidedFoods: shortText,
  hardHabit: shortText,
  conditions: v.pipe(v.array(v.string()), v.maxLength(12)),
  takesPrescriptionMedicine: v.nullable(v.boolean()),
  pregnancyStatus: v.nullable(v.picklist(['none', 'pregnant', 'breastfeeding', 'unsure'])),
  injuries: shortText,
  cloudAiConsent: v.boolean(),
});

export const dailyCheckInSchema = v.strictObject({
  date: v.string(),
  sleepHours: nullableNumber(0, 16),
  energy: nullableNumber(1, 5),
  stress: nullableNumber(1, 5),
  availableMinutes: nullableNumber(0, 240),
});

const computedSchema = v.strictObject({
  bmi: nullableNumber(5, 100),
  bmrKcal: nullableNumber(500, 5000),
  tdeeKcal: nullableNumber(500, 10000),
  calorieTarget: v.nullable(v.tuple([v.pipe(v.number(), v.minValue(500), v.maxValue(10000)), v.pipe(v.number(), v.minValue(500), v.maxValue(10000))])),
  proteinTargetG: v.nullable(v.tuple([v.pipe(v.number(), v.minValue(0), v.maxValue(500)), v.pipe(v.number(), v.minValue(0), v.maxValue(500))])),
});

const safetySchema = v.strictObject({
  mode: v.picklist(['general_wellness', 'caution']),
  flags: v.array(v.string()),
  notices: v.array(v.string()),
});

const alternativeSchema = v.strictObject({
  title: shortText,
  why: shortText,
  how: shortText,
  evidence: shortText,
  evidenceRefs: v.array(v.string()),
});

const actionSchema = v.strictObject({
  id: v.string(),
  kind: v.picklist(['nutrition', 'movement', 'recovery']),
  title: shortText,
  why: shortText,
  how: shortText,
  evidence: shortText,
  evidenceRefs: v.array(v.string()),
  alternatives: v.array(alternativeSchema),
  alternativeIndex: v.number(),
  status: v.picklist(['pending', 'completed', 'skipped']),
});

export const dailyPlanSchema = v.strictObject({
  schemaVersion: v.literal(1),
  date: v.string(),
  generatedAt: v.string(),
  source: v.picklist(['rules', 'ai']),
  summary: v.string(),
  confidence: v.picklist(['low', 'medium', 'high']),
  dataGap: v.nullable(v.string()),
  safety: safetySchema,
  computed: computedSchema,
  actions: v.pipe(v.array(actionSchema), v.length(3)),
});

export const healthContextSchema = v.strictObject({
  contextVersion: v.literal(1),
  stableProfile: v.strictObject({
    goal: v.nullable(v.picklist(['fat_loss', 'muscle_gain', 'energy', 'sleep'])),
    ageBand: v.nullable(v.picklist(['18-24', '25-34', '35-44', '45-54', '55-64', '65+'])),
    sexAtBirth: v.nullable(v.picklist(['female', 'male'])),
    heightCm: nullableNumber(100, 230),
    weightKg: nullableNumber(30, 300),
    activityLevel: v.nullable(v.picklist(['sedentary', 'light', 'moderate', 'high'])),
    trainingDaysPerWeek: nullableNumber(0, 14),
    dietPattern: v.nullable(v.picklist(['omnivore', 'vegetarian', 'vegan', 'other'])),
    allergies: shortText,
    avoidedFoods: shortText,
    hardHabit: shortText,
    conditions: v.pipe(v.array(v.string()), v.maxLength(12)),
    takesPrescriptionMedicine: v.nullable(v.boolean()),
    pregnancyStatus: v.nullable(v.picklist(['none', 'pregnant', 'breastfeeding', 'unsure'])),
    injuries: shortText,
  }),
  today: dailyCheckInSchema,
  computed: computedSchema,
  safety: safetySchema,
});
