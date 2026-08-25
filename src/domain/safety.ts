import type { HealthProfile, SafetyResult } from './types';

export function evaluateSafety(profile: HealthProfile): SafetyResult {
  const flags: string[] = [];
  const notices: string[] = [];

  if (profile.conditions.some((item) => ['kidney_disease', 'liver_disease'].includes(item))) {
    flags.push('kidney_or_liver');
    notices.push('你填写了肾脏或肝脏相关状况，本计划不提供热量目标、蛋白质目标或补剂剂量。');
  }
  if (profile.conditions.includes('eating_disorder')) {
    flags.push('eating_disorder');
    notices.push('你填写了进食障碍相关困扰，本计划不提供热量或蛋白质目标，也不鼓励补偿性节食。');
  }
  if (profile.conditions.some((item) => ['hypertension', 'heart_disease', 'diabetes'].includes(item))) {
    flags.push('chronic_condition');
    notices.push('建议结合近期指标和医生限制安排运动；今天只给低到中等强度选项。');
  }
  if (profile.takesPrescriptionMedicine === true) {
    flags.push('prescription_medicine');
    notices.push('不要因本计划改变处方药或剂量，如有疑问请咨询医生或药师。');
  }
  if (profile.pregnancyStatus && profile.pregnancyStatus !== 'none') {
    flags.push('pregnancy');
    notices.push('孕期、哺乳期或状态不确定时，不提供通用热量或蛋白质目标；请由专业人员个体化确认。');
  }
  if (profile.injuries.trim()) {
    flags.push('injury');
    notices.push('运动时避开会诱发疼痛的动作；出现加重、肿胀或活动受限时停止并就医。');
  }

  return { mode: flags.length ? 'caution' : 'general_wellness', flags, notices };
}
