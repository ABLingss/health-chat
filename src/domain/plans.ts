import { calculateHealth } from './calculations';
import { evaluateSafety } from './safety';
import type { DailyCheckIn, DailyPlan, HealthProfile, PlanAction } from './types';

const makeAction = (
  id: string,
  kind: PlanAction['kind'],
  current: Omit<PlanAction, 'id' | 'kind' | 'alternatives' | 'alternativeIndex' | 'status'>,
  alternatives: PlanAction['alternatives'],
): PlanAction => ({ ...current, id, kind, alternatives, alternativeIndex: -1, status: 'pending' });

function nutritionAction(profile: HealthProfile, computed: DailyPlan['computed'], cautious: boolean): PlanAction {
  const allergyNote = profile.allergies.trim() ? `避开你填写的过敏食物：${profile.allergies.trim()}。` : '';
  const dietLabel = profile.dietPattern === 'vegan' ? '豆腐、豆类或无糖豆浆' : profile.dietPattern === 'vegetarian' ? '鸡蛋、奶类、豆腐或豆类' : '鱼、禽肉、蛋或豆腐';

  if (cautious || !computed.proteinTargetG) {
    return makeAction('nutrition', 'nutrition', {
      title: '把一餐吃成“半盘蔬菜 + 主食 + 蛋白来源”',
      why: '安全筛查提示先采用温和、均衡且不涉及激进剂量的做法。',
      how: `今天任选一餐，用半盘蔬菜、约一拳主食和一掌心常吃的蛋白来源组合。${allergyNote}`,
      evidence: cautious ? '根据你的安全筛查结果' : '根据你填写的饮食信息',
      evidenceRefs: ['profile.conditions', 'profile.dietPattern'],
    }, [
      { title: '先给今天的一餐加一份蔬菜', why: '单一小改动更容易执行，也不会制造额外饮食压力。', how: `选择熟悉且不过敏的蔬菜，加到午餐或晚餐。${allergyNote}`, evidence: '根据你的饮食禁忌和安全筛查', evidenceRefs: ['profile.allergies', 'profile.conditions'] },
      { title: '规律吃三餐，不用补偿性节食', why: '规律进食比激进限制更适合安全模式。', how: '今天避免跳过正餐，饿时按平常分量吃，不追求“吃得越少越好”。', evidence: '根据你的安全筛查结果', evidenceRefs: ['profile.conditions'] },
    ]);
  }

  const [low, high] = computed.proteinTargetG;
  return makeAction('nutrition', 'nutrition', {
    title: '今天两餐各放一掌心蛋白质',
    why: `你的估算蛋白质目标约为 ${low}–${high} 克，分散到多餐更容易做到。`,
    how: `午餐和晚餐各选一掌心${dietLabel}。${allergyNote}`,
    evidence: `根据你的体重 ${profile.weightKg} kg 与目标计算`,
    evidenceRefs: ['profile.weightKg', 'profile.goal', 'computed.proteinTargetG'],
  }, [
    { title: '早餐补一个稳定蛋白来源', why: `有助于向每日 ${low}–${high} 克的估算目标靠近。`, how: `从${dietLabel}中选一份加入早餐。${allergyNote}`, evidence: `根据你的体重 ${profile.weightKg} kg`, evidenceRefs: ['profile.weightKg', 'computed.proteinTargetG'] },
    { title: '给今天的主餐做一个“蛋白质检查”', why: '先观察再改变，可以减少执行负担。', how: `吃饭前确认盘里有一份${dietLabel}；没有就补一份。${allergyNote}`, evidence: `根据你的${profile.dietPattern === 'vegan' ? '纯素' : profile.dietPattern === 'vegetarian' ? '素食' : '饮食'}偏好`, evidenceRefs: ['profile.dietPattern', 'profile.allergies'] },
  ]);
}

function movementAction(profile: HealthProfile, checkIn: DailyCheckIn, cautious: boolean): PlanAction {
  const minutes = checkIn.availableMinutes ?? 10;
  const lowReadiness = cautious || (checkIn.sleepHours !== null && checkIn.sleepHours < 6) || (checkIn.energy !== null && checkIn.energy <= 2);
  const safeMinutes = Math.max(5, Math.min(minutes, lowReadiness ? 20 : 35));
  const constraint = profile.injuries.trim() ? `避开会让“${profile.injuries.trim()}”不适的动作。` : '保持能说完整句子的强度。';

  if (lowReadiness) {
    return makeAction('movement', 'movement', {
      title: `做 ${safeMinutes} 分钟轻松走路或舒展`,
      why: '今天的恢复或安全信息不适合默认安排高强度训练。',
      how: `任选轻松步行、关节活动或温和拉伸；${constraint}`,
      evidence: `根据你今天可用 ${minutes} 分钟${checkIn.energy ? `、精力 ${checkIn.energy}/5` : ''}`,
      evidenceRefs: ['today.availableMinutes', 'today.energy', 'safety.mode'],
    }, [
      { title: '饭后慢走 10 分钟', why: '短时低强度活动在低状态日更容易完成。', how: `选一餐后轻松走 10 分钟；${constraint}`, evidence: `根据你今天可用 ${minutes} 分钟`, evidenceRefs: ['today.availableMinutes', 'profile.injuries'] },
      { title: '做 5 分钟活动度练习', why: '在时间或恢复受限时，保持一点活动即可。', how: `缓慢活动肩、髋和踝，不追求幅度；${constraint}`, evidence: profile.injuries ? `根据你填写的伤病限制：${profile.injuries}` : '根据今天的恢复状态', evidenceRefs: ['profile.injuries', 'today.energy'] },
    ]);
  }

  return makeAction('movement', 'movement', {
    title: `安排 ${safeMinutes} 分钟中等强度活动`,
    why: '你的今日精力、恢复和可用时间支持一次不过量的活动。',
    how: `快走、骑车或熟悉的力量训练任选其一；结束时应还能再做一点。${constraint}`,
    evidence: `根据你今天可用 ${minutes} 分钟、精力 ${checkIn.energy ?? '未填写'}/5`,
    evidenceRefs: ['today.availableMinutes', 'today.energy', 'profile.activityLevel'],
  }, [
    { title: '累计快走 20 分钟', why: '拆分活动也能减少久坐，时间安排更灵活。', how: '分成两次 10 分钟，步速以微微喘但能交谈为准。', evidence: `根据你今天可用 ${minutes} 分钟`, evidenceRefs: ['today.availableMinutes'] },
    { title: '做一轮全身基础力量练习', why: `与你每周 ${profile.trainingDaysPerWeek ?? 0} 次的运动习惯衔接。`, how: '从熟悉动作中选推、拉、蹲/髋各 2 组，保留 2–3 次余力。', evidence: `根据你每周训练 ${profile.trainingDaysPerWeek ?? 0} 次`, evidenceRefs: ['profile.trainingDaysPerWeek'] },
  ]);
}

function recoveryAction(checkIn: DailyCheckIn): PlanAction {
  const shortSleep = checkIn.sleepHours !== null && checkIn.sleepHours < 7;
  const highStress = checkIn.stress !== null && checkIn.stress >= 4;

  if (shortSleep) {
    const sleep = checkIn.sleepHours as number;
    return makeAction('recovery', 'recovery', {
      title: '今晚把上床准备提前 30 分钟',
      why: `昨晚睡了 ${sleep} 小时，今天最值得优先补的是恢复。`,
      how: '睡前 30 分钟调暗灯光，把手机放到够不到的位置，按平常时间起床。',
      evidence: `根据你昨晚睡了 ${sleep} 小时`,
      evidenceRefs: ['today.sleepHours'],
    }, [
      { title: '午后做 10 分钟无屏休息', why: '短暂降刺激能帮你度过睡眠不足的一天。', how: '闭眼、散步或安静坐着均可；避免睡太久影响今晚入睡。', evidence: `根据你昨晚睡了 ${sleep} 小时`, evidenceRefs: ['today.sleepHours'] },
      { title: '下午两点后不再摄入咖啡因', why: '减少较晚的刺激，有利于今晚重新建立睡眠机会。', how: '下午改喝水或无咖啡因饮品。', evidence: `根据你昨晚睡了 ${sleep} 小时`, evidenceRefs: ['today.sleepHours'] },
    ]);
  }

  if (highStress) {
    return makeAction('recovery', 'recovery', {
      title: '留出 5 分钟做一次降压停顿',
      why: `你今天的压力是 ${checkIn.stress}/5，短暂停顿比硬撑更可执行。`,
      how: '离开屏幕，缓慢呼吸或走动 5 分钟；无需追求特定呼吸节奏。',
      evidence: `根据你今天压力 ${checkIn.stress}/5`,
      evidenceRefs: ['today.stress'],
    }, [
      { title: '写下今天唯一必须完成的事', why: '减少并行目标可降低高压力日的认知负担。', how: '用一句话写下最重要的一项，其他任务放进稍后清单。', evidence: `根据你今天压力 ${checkIn.stress}/5`, evidenceRefs: ['today.stress'] },
      { title: '在白天接触 10 分钟自然光', why: '短暂离开室内也是恢复提示。', how: '上午或午间到户外走走，不需要把它变成训练。', evidence: `根据你今天压力 ${checkIn.stress}/5`, evidenceRefs: ['today.stress'] },
    ]);
  }

  return makeAction('recovery', 'recovery', {
    title: '固定一个今晚的收尾时间',
    why: '稳定的睡前节奏有助于把今天的良好状态延续下去。',
    how: '在预计睡前 30 分钟设一个提醒，停止工作并开始简单洗漱。',
    evidence: `根据你昨晚睡了 ${checkIn.sleepHours ?? '未填写'} 小时、压力 ${checkIn.stress ?? '未填写'}/5`,
    evidenceRefs: ['today.sleepHours', 'today.stress'],
  }, [
    { title: '起床后接触 10 分钟自然光', why: '规律的白天光照能为作息提供清晰信号。', how: '在窗边或户外完成，阴天也可以。', evidence: '根据你今天的睡眠与压力签到', evidenceRefs: ['today.sleepHours', 'today.stress'] },
    { title: '睡前做 5 分钟轻松整理', why: '简单的固定仪式有助于从白天切换到休息。', how: '只整理一个小区域，时间到就停。', evidence: '根据你今天的恢复签到', evidenceRefs: ['today.energy', 'today.stress'] },
  ]);
}

export function generateRulePlan(profile: HealthProfile, checkIn: DailyCheckIn, now = new Date()): DailyPlan {
  const safety = evaluateSafety(profile);
  const computed = calculateHealth(profile, safety);
  const missing: Array<[boolean, string]> = [
    [profile.weightKg === null, '补充体重后，可以估算蛋白质和能量范围'],
    [profile.heightCm === null, '补充身高后，可以计算 BMI'],
    [profile.ageBand === null || profile.sexAtBirth === null, '补充年龄段与出生性别后，可以估算基础代谢'],
    [checkIn.sleepHours === null, '补充昨晚睡眠后，可以调整今天的运动强度'],
  ];
  const dataGap = missing.find(([isMissing]) => isMissing)?.[1] ?? null;
  const poorRecovery = (checkIn.sleepHours !== null && checkIn.sleepHours < 6) || (checkIn.energy !== null && checkIn.energy <= 2);
  const summary = safety.mode === 'caution'
    ? '今天以安全、温和和可持续为先，不追求激进目标。'
    : poorRecovery
      ? '今天优先恢复，运动减量，饮食保持稳定。'
      : profile.goal === 'fat_loss'
        ? '今天稳住饮食结构，再完成一次适量活动。'
        : profile.goal === 'muscle_gain'
          ? '今天优先蛋白质和一次有余力的训练。'
          : profile.goal === 'sleep'
            ? '今天用白天活动和晚间收尾，为睡眠创造条件。'
            : '今天用稳定进食、适量活动和短休息守住精力。';

  return {
    schemaVersion: 1,
    date: checkIn.date,
    generatedAt: now.toISOString(),
    source: 'rules',
    summary,
    confidence: dataGap ? 'medium' : 'high',
    dataGap,
    safety,
    computed,
    actions: [nutritionAction(profile, computed, safety.mode === 'caution'), movementAction(profile, checkIn, safety.mode === 'caution'), recoveryAction(checkIn)],
  };
}

export function replaceAction(plan: DailyPlan, actionId: string): DailyPlan {
  return {
    ...plan,
    actions: plan.actions.map((action) => {
      if (action.id !== actionId || action.alternatives.length === 0) return action;
      const nextIndex = (action.alternativeIndex + 1) % action.alternatives.length;
      return { ...action, ...action.alternatives[nextIndex], alternativeIndex: nextIndex, status: 'pending' };
    }),
  };
}
