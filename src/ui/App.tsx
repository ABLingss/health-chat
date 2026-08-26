import { useEffect, useMemo, useState } from 'preact/hooks';
import { enhancePlanWithAi } from '../adapters/api';
import { storage } from '../adapters/storage';
import { generateRulePlan, replaceAction } from '../domain/plans';
import { emptyProfile, type DailyCheckIn, type DailyPlan, type HealthProfile, type PlanAction } from '../domain/types';

type Stage = 'loading' | 'welcome' | 'onboarding' | 'app';
type Tab = 'analysis' | 'today' | 'store' | 'me';
type AiStream = { phase: 'reasoning' | 'content'; reasoning: string; content: string } | null;

const goalOptions = [
  ['fat_loss', '轻松减脂', '改善饮食结构，不走极端'],
  ['muscle_gain', '增肌塑形', '吃够、练好，也要恢复'],
  ['energy', '提升精力', '让白天状态更稳定'],
  ['sleep', '睡得更好', '从今天的节奏开始调整'],
] as const;

const activityOptions = [
  ['sedentary', '久坐为主'], ['light', '轻量活动'], ['moderate', '中等活跃'], ['high', '高度活跃'],
] as const;

const conditionOptions = [
  ['hypertension', '高血压'], ['diabetes', '糖尿病'], ['heart_disease', '心脏疾病'],
  ['kidney_disease', '肾脏疾病'], ['liver_disease', '肝脏疾病'], ['eating_disorder', '进食障碍相关困扰'],
] as const;

const stepMeta = [
  ['你的主要目标', '先聚焦一件最想改善的事'],
  ['认识一下你', '用于完成基础估算，不确定可以留空'],
  ['平常怎么动', '活动量会影响今天的运动建议'],
  ['怎么吃更现实', '我们会避开过敏和你不想吃的东西'],
  ['先确认安全边界', '这些信息只用于降低建议风险'],
  ['今天状态如何', '20 秒签到，建议会随状态调整'],
] as const;

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const emptyCheckIn = (): DailyCheckIn => ({ date: localDate(), sleepHours: null, energy: null, stress: null, availableMinutes: null });

function OptionButton({ selected, title, detail, onClick }: { selected: boolean; title: string; detail?: string; onClick: () => void }) {
  return <button type="button" class={`option ${selected ? 'selected' : ''}`} onClick={onClick}>
    <span class="option-mark">{selected ? '✓' : ''}</span>
    <span><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
  </button>;
}

function Scale({ value, onChange, max = 5 }: { value: number | null; onChange: (value: number | null) => void; max?: number }) {
  return <div class="scale">
    {Array.from({ length: max }, (_, index) => index + 1).map((item) => (
      <button type="button" class={value === item ? 'active' : ''} onClick={() => onChange(item)}>{item}</button>
    ))}
    <button type="button" class={value === null ? 'active unknown' : 'unknown'} onClick={() => onChange(null)}>不确定</button>
  </div>;
}

function Welcome({ onStart }: { onStart: () => void }) {
  return <main class="welcome-shell">
    <div class="brand"><span class="brand-dot" /> 好好</div>
    <section class="hero">
      <div class="eyebrow">今天，不用做到满分</div>
      <h1>只做三件<br /><em>真正值得</em>的事</h1>
      <p>用 2 分钟告诉我们你的状态，得到今天的营养、运动和恢复建议。</p>
      <div class="preview-stack" aria-hidden="true">
        <div class="preview-card back">恢复 · 给今天留一点余地</div>
        <div class="preview-card middle">运动 · 适合当下的强度</div>
        <div class="preview-card front"><span>01</span><strong>营养</strong><br />从下一餐开始的小改变</div>
      </div>
    </section>
    <button class="primary wide" onClick={onStart}>开始我的今日计划 <span>→</span></button>
    <p class="privacy-line"><span>⌂</span> 健康档案默认只保存在这台设备</p>
  </main>;
}

function Onboarding({ initialProfile, initialStep, onDone, onCancel }: {
  initialProfile: HealthProfile;
  initialStep: number;
  onDone: (profile: HealthProfile, checkIn: DailyCheckIn) => Promise<void>;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [profile, setProfile] = useState(initialProfile);
  const [checkIn, setCheckIn] = useState(emptyCheckIn());
  const [submitting, setSubmitting] = useState(false);
  const update = <K extends keyof HealthProfile>(key: K, value: HealthProfile[K]) => setProfile((current) => ({ ...current, [key]: value, updatedAt: new Date().toISOString() }));
  const setNumber = <K extends 'heightCm' | 'weightKg' | 'trainingDaysPerWeek'>(key: K, raw: string) => update(key, raw === '' ? null : Number(raw));
  const toggleCondition = (condition: string) => update('conditions', profile.conditions.includes(condition) ? profile.conditions.filter((item) => item !== condition) : [...profile.conditions, condition]);

  const submit = async () => {
    setSubmitting(true);
    try { await onDone(profile, checkIn); } finally { setSubmitting(false); }
  };

  return <main class="onboarding-shell">
    <header class="onboarding-header">
      <button class="back-button" aria-label="返回" onClick={() => step > 0 ? setStep(step - 1) : onCancel?.()}>←</button>
      <div class="progress"><span style={{ width: `${((step + 1) / 6) * 100}%` }} /></div>
      <span class="step-count">{step + 1}/6</span>
    </header>
    <section class="step-copy">
      <div class="eyebrow">{step === 5 ? '每日签到' : '建立档案'}</div>
      <h2>{stepMeta[step]?.[0]}</h2>
      <p>{stepMeta[step]?.[1]}</p>
    </section>

    <section class="step-body">
      {step === 0 && <div class="option-grid">
        {goalOptions.map(([value, title, detail]) => <OptionButton selected={profile.goal === value} title={title} detail={detail} onClick={() => update('goal', value)} />)}
        <OptionButton selected={profile.goal === null} title="还不确定" detail="先给我一份通用建议" onClick={() => update('goal', null)} />
      </div>}

      {step === 1 && <div class="form-stack">
        <label>年龄段<select value={profile.ageBand ?? ''} onChange={(event) => update('ageBand', (event.currentTarget.value || null) as HealthProfile['ageBand'])}>
          <option value="">不确定 / 暂不填写</option>{['18-24', '25-34', '35-44', '45-54', '55-64', '65+'].map((age) => <option value={age}>{age} 岁</option>)}
        </select></label>
        <div class="field-group"><span>出生性别 <small>仅用于代谢公式</small></span><div class="segmented">
          <button class={profile.sexAtBirth === 'female' ? 'active' : ''} onClick={() => update('sexAtBirth', 'female')}>女性</button>
          <button class={profile.sexAtBirth === 'male' ? 'active' : ''} onClick={() => update('sexAtBirth', 'male')}>男性</button>
          <button class={profile.sexAtBirth === null ? 'active' : ''} onClick={() => update('sexAtBirth', null)}>不确定</button>
        </div></div>
        <div class="two-columns">
          <label>身高 <span class="input-unit"><input inputMode="decimal" type="number" min="100" max="230" value={profile.heightCm ?? ''} onInput={(event) => setNumber('heightCm', event.currentTarget.value)} placeholder="不确定" /><b>cm</b></span></label>
          <label>体重 <span class="input-unit"><input inputMode="decimal" type="number" min="30" max="300" step="0.1" value={profile.weightKg ?? ''} onInput={(event) => setNumber('weightKg', event.currentTarget.value)} placeholder="不确定" /><b>kg</b></span></label>
        </div>
      </div>}

      {step === 2 && <div class="form-stack">
        <div class="field-group"><span>日常活动量</span><div class="option-grid compact">
          {activityOptions.map(([value, label]) => <OptionButton selected={profile.activityLevel === value} title={label} onClick={() => update('activityLevel', value)} />)}
          <OptionButton selected={profile.activityLevel === null} title="不确定" onClick={() => update('activityLevel', null)} />
        </div></div>
        <label>每周通常训练几次？<span class="input-unit full"><input type="number" inputMode="numeric" min="0" max="14" value={profile.trainingDaysPerWeek ?? ''} onInput={(event) => setNumber('trainingDaysPerWeek', event.currentTarget.value)} placeholder="不确定" /><b>次</b></span></label>
      </div>}

      {step === 3 && <div class="form-stack">
        <label>饮食方式<select value={profile.dietPattern ?? ''} onChange={(event) => update('dietPattern', (event.currentTarget.value || null) as HealthProfile['dietPattern'])}>
          <option value="">不确定 / 其他</option><option value="omnivore">均衡饮食（荤素都吃）</option><option value="vegetarian">蛋奶素</option><option value="vegan">纯素</option><option value="other">其他</option>
        </select></label>
        <label>食物过敏 <small>没有可留空</small><input value={profile.allergies} onInput={(event) => update('allergies', event.currentTarget.value)} placeholder="例如：花生、虾" /></label>
        <label>不能吃或不想吃<input value={profile.avoidedFoods} onInput={(event) => update('avoidedFoods', event.currentTarget.value)} placeholder="例如：乳制品、香菜" /></label>
        <label>最难改变的习惯<input value={profile.hardHabit} onInput={(event) => update('hardHabit', event.currentTarget.value)} placeholder="例如：经常加班吃夜宵" /></label>
        <p class="form-hint">请不要在自由文本中填写姓名、医院号或联系方式。</p>
      </div>}

      {step === 4 && <div class="form-stack">
        <div class="field-group"><span>已知健康状况 <small>可多选；没有就不选</small></span><div class="chip-grid">
          {conditionOptions.map(([value, label]) => <button class={profile.conditions.includes(value) ? 'active' : ''} onClick={() => toggleCondition(value)}>{profile.conditions.includes(value) ? '✓ ' : ''}{label}</button>)}
        </div></div>
        <div class="field-group"><span>正在使用处方药？</span><div class="segmented">
          <button class={profile.takesPrescriptionMedicine === false ? 'active' : ''} onClick={() => update('takesPrescriptionMedicine', false)}>没有</button>
          <button class={profile.takesPrescriptionMedicine === true ? 'active' : ''} onClick={() => update('takesPrescriptionMedicine', true)}>有</button>
          <button class={profile.takesPrescriptionMedicine === null ? 'active' : ''} onClick={() => update('takesPrescriptionMedicine', null)}>不确定</button>
        </div></div>
        <label>孕哺状态<select value={profile.pregnancyStatus ?? ''} onChange={(event) => update('pregnancyStatus', (event.currentTarget.value || null) as HealthProfile['pregnancyStatus'])}>
          <option value="">不适用 / 不确定</option><option value="none">未孕且未哺乳</option><option value="pregnant">孕期</option><option value="breastfeeding">哺乳期</option><option value="unsure">状态不确定</option>
        </select></label>
        <label>伤病或动作限制<input value={profile.injuries} onInput={(event) => update('injuries', event.currentTarget.value)} placeholder="例如：右膝下蹲时疼痛" /></label>
        <aside class="safety-note">这不是诊断。如果你正有胸痛、呼吸困难、意识异常等紧急症状，请立即联系当地急救服务。</aside>
      </div>}

      {step === 5 && <div class="form-stack checkin">
        <label>昨晚睡了多久？<span class="input-unit full"><input type="number" inputMode="decimal" min="0" max="16" step="0.1" value={checkIn.sleepHours ?? ''} onInput={(event) => setCheckIn({ ...checkIn, sleepHours: event.currentTarget.value === '' ? null : Number(event.currentTarget.value) })} placeholder="不确定" /><b>小时</b></span></label>
        <div class="field-group"><span>今天精力 <small>1 很低 · 5 很好</small></span><Scale value={checkIn.energy} onChange={(energy) => setCheckIn({ ...checkIn, energy })} /></div>
        <div class="field-group"><span>今天压力 <small>1 很低 · 5 很高</small></span><Scale value={checkIn.stress} onChange={(stress) => setCheckIn({ ...checkIn, stress })} /></div>
        <div class="field-group"><span>今天可以留多少时间运动？</span><div class="segmented time-options">
          {[0, 10, 20, 30, 45].map((minutes) => <button class={checkIn.availableMinutes === minutes ? 'active' : ''} onClick={() => setCheckIn({ ...checkIn, availableMinutes: minutes })}>{minutes === 0 ? '没时间' : `${minutes} 分`}</button>)}
          <button class={checkIn.availableMinutes === null ? 'active' : ''} onClick={() => setCheckIn({ ...checkIn, availableMinutes: null })}>不确定</button>
        </div></div>
        <label class="consent-row"><input type="checkbox" checked={profile.cloudAiConsent} onChange={(event) => update('cloudAiConsent', event.currentTarget.checked)} /><span><strong>允许云端 AI 优化表达（可选）</strong><small>会发送去标识化的档案摘要和今日签到；不勾选也能获得完整规则建议。</small></span></label>
      </div>}
    </section>

    <footer class="step-footer">
      <button class="primary wide" disabled={submitting} onClick={() => step < 5 ? setStep(step + 1) : void submit()}>{submitting ? '正在生成…' : step < 5 ? '继续' : '看看今天最值得做什么'} <span>→</span></button>
      <p>{step < 5 ? '所有问题都可以不确定或留空' : '内容用于一般健康教育，不替代医生诊断与治疗'}</p>
    </footer>
  </main>;
}

const kindCopy: Record<PlanAction['kind'], { number: string; label: string; icon: string }> = {
  nutrition: { number: '01', label: '营养', icon: '◒' }, movement: { number: '02', label: '运动', icon: '↗' }, recovery: { number: '03', label: '恢复', icon: '☾' },
};

function TodayView({ plan, onUpdate, aiStream }: { plan: DailyPlan; onUpdate: (plan: DailyPlan) => Promise<void>; aiStream: AiStream | null }) {
  const completed = plan.actions.filter((action) => action.status === 'completed').length;
  const updateStatus = (id: string, status: PlanAction['status']) => onUpdate({ ...plan, actions: plan.actions.map((action) => action.id === id ? { ...action, status } : action) });
  return <div class="page today-page">
    <header class="page-header">
      <div><span class="date-label">{new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())}</span><h1>今天，做好这三件事</h1></div>
      <div class="avatar">好</div>
    </header>
    <section class="summary-card">
      <div><span class="pulse" /> 今日重点</div><strong>{plan.summary}</strong>
      <small>{plan.source === 'ai' ? '规则校验 + AI 表达' : '本地规则生成 · 无需联网'}</small>
    </section>
    {plan.safety.notices.length > 0 && <aside class="warning"><strong>安全提醒</strong>{plan.safety.notices.map((notice) => <p>{notice}</p>)}</aside>}
    {aiStream && <section class="ai-stream-card">
      <div class="ai-stream-head"><span class="pulse" />AI 正在润色建议表达{aiStream.phase === 'reasoning' ? ' · 思考中' : ' · 生成中'}</div>
      {aiStream.reasoning && <details><summary>查看思考过程</summary><pre class="reasoning-text">{aiStream.reasoning}</pre></details>}
      {aiStream.phase === 'content' && aiStream.content && <pre class="content-text">{aiStream.content}</pre>}
    </section>}
    <div class="action-list">
      {plan.actions.map((action) => {
        const meta = kindCopy[action.kind];
        return <article class={`action-card ${action.status}`}>
          <header><span class="action-number">{meta.number}</span><span class="action-kind">{meta.icon} {meta.label}</span>{action.status !== 'pending' && <span class="status-pill">{action.status === 'completed' ? '已完成' : '已跳过'}</span>}</header>
          <h2>{action.title}</h2>
          <p>{action.why}</p>
          <div class="how"><strong>怎么做</strong><span>{action.how}</span></div>
          <div class="evidence">依据 · {action.evidence}</div>
          <footer>
            <button class="done-button" onClick={() => void updateStatus(action.id, action.status === 'completed' ? 'pending' : 'completed')}>{action.status === 'completed' ? '撤销完成' : '✓ 完成'}</button>
            <button onClick={() => void onUpdate(replaceAction(plan, action.id))}>换一个</button>
            <button onClick={() => void updateStatus(action.id, action.status === 'skipped' ? 'pending' : 'skipped')}>{action.status === 'skipped' ? '恢复' : '跳过'}</button>
          </footer>
        </article>;
      })}
    </div>
    <section class="day-progress"><span>今日进度</span><strong>{completed}/3</strong><div><i style={{ width: `${(completed / 3) * 100}%` }} /></div></section>
    {plan.dataGap && <aside class="data-gap"><span>让明天更准确</span><p>{plan.dataGap}</p></aside>}
  </div>;
}

function AnalysisView({ plan, profile }: { plan: DailyPlan; profile: HealthProfile }) {
  const metrics = [
    ['BMI', plan.computed.bmi?.toFixed(1) ?? '—', '由身高体重估算'],
    ['每日消耗', plan.computed.tdeeKcal ? `${plan.computed.tdeeKcal}` : '—', 'kcal 估算值'],
    ['蛋白质', plan.computed.proteinTargetG ? `${plan.computed.proteinTargetG[0]}–${plan.computed.proteinTargetG[1]}` : '—', '克 / 天估算范围'],
    ['能量目标', plan.computed.calorieTarget ? `${plan.computed.calorieTarget[0]}–${plan.computed.calorieTarget[1]}` : '—', 'kcal / 天估算范围'],
  ];
  const fields = [profile.goal, profile.ageBand, profile.sexAtBirth, profile.heightCm, profile.weightKg, profile.activityLevel, profile.dietPattern];
  const completeness = Math.round((fields.filter((item) => item !== null).length / fields.length) * 100);
  return <div class="page">
    <header class="simple-header"><span class="eyebrow">健康分析</span><h1>你的基础概览</h1><p>只显示可解释的确定性估算，不做诊断。</p></header>
    <section class="completeness"><div><span>档案完整度</span><strong>{completeness}%</strong></div><div class="bar"><i style={{ width: `${completeness}%` }} /></div><small>{plan.dataGap ?? '基础档案已足够生成今日计划'}</small></section>
    <div class="metric-grid">{metrics.map(([label, value, note]) => <article><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</div>
    <aside class="explain-card"><strong>这些数字怎么来的？</strong><p>BMI 来自身高体重；基础代谢使用 Mifflin–St Jeor 公式；每日消耗结合活动水平。它们是起点，不是精确处方。</p></aside>
    {plan.safety.mode === 'caution' && <aside class="warning"><strong>当前为安全模式</strong><p>已关闭激进热量缺口、高强度默认训练和不适合的蛋白质目标。</p></aside>}
  </div>;
}

function StoreView() {
  return <div class="page empty-page"><div class="empty-illustration">◌</div><span class="eyebrow">商城</span><h1>即将上线</h1><p>健康建议与商品推荐会保持清晰分离。MVP 暂不提供购买功能。</p></div>;
}

function MeView({ profile, onEdit, onClear }: { profile: HealthProfile; onEdit: () => void; onClear: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const exportData = async () => {
    const data = await storage.exportAll();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `health-chat-export-${localDate()}.json`; anchor.click();
    URL.revokeObjectURL(url);
  };
  return <div class="page">
    <header class="simple-header"><span class="eyebrow">我的</span><h1>数据与隐私</h1><p>你可以随时修改、导出或彻底清空。</p></header>
    <section class="privacy-card"><div class="privacy-icon">⌂</div><div><strong>本地优先</strong><p>档案、签到、计划和完成状态保存在这台设备的 IndexedDB 中。</p></div></section>
    <section class="settings-list">
      <button onClick={onEdit}><span><strong>重新填写健康档案</strong><small>当前目标：{goalOptions.find(([value]) => value === profile.goal)?.[1] ?? '通用健康'}</small></span><b>›</b></button>
      <button onClick={() => void exportData()}><span><strong>导出本地数据</strong><small>下载可读的 JSON 文件</small></span><b>↓</b></button>
      <div class="setting-row"><span><strong>云端 AI</strong><small>{profile.cloudAiConsent ? '已允许发送去标识化摘要' : '未授权，使用纯本地规则'}</small></span><b>{profile.cloudAiConsent ? '开' : '关'}</b></div>
    </section>
    {!confirming ? <button class="danger-link" onClick={() => setConfirming(true)}>清空这台设备上的全部数据</button> : <aside class="confirm-clear"><strong>确定彻底清空？</strong><p>这会删除档案、签到和所有计划，且无法恢复。你可以先导出。</p><div><button onClick={() => setConfirming(false)}>取消</button><button class="danger" onClick={() => void onClear()}>确认清空</button></div></aside>}
    <p class="medical-footer">好好提供一般健康教育与生活方式支持，不替代医疗诊断、治疗或处方建议。</p>
  </div>;
}

function BottomNav({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const tabs: Array<[Tab, string, string]> = [['analysis', '健康分析', '◫'], ['today', '每日建议', '✦'], ['store', '商城', '◇'], ['me', '我的', '○']];
  return <nav class="bottom-nav">{tabs.map(([value, label, icon]) => <button class={tab === value ? 'active' : ''} onClick={() => onChange(value)}><span>{icon}</span>{label}</button>)}</nav>;
}

export function App() {
  const [stage, setStage] = useState<Stage>('loading');
  const [profile, setProfile] = useState<HealthProfile>(emptyProfile());
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [initialStep, setInitialStep] = useState(0);
  const [tab, setTab] = useState<Tab>('today');
  const [aiStream, setAiStream] = useState<AiStream>(null);

  useEffect(() => {
    void (async () => {
      const savedProfile = await storage.getProfile();
      if (!savedProfile) { setStage('welcome'); return; }
      setProfile(savedProfile);
      const savedPlan = await storage.getPlan(localDate());
      if (savedPlan) { setPlan(savedPlan); setStage('app'); return; }
      setInitialStep(5); setStage('onboarding');
    })();
  }, []);

  const planForViews = useMemo(() => plan, [plan]);
  const finishOnboarding = async (nextProfile: HealthProfile, checkIn: DailyCheckIn) => {
    const inRange = (value: number | null, min: number, max: number) => value !== null && Number.isFinite(value) && value >= min && value <= max ? value : null;
    const persistedProfile = {
      ...nextProfile,
      updatedAt: new Date().toISOString(),
      heightCm: inRange(nextProfile.heightCm, 100, 230),
      weightKg: inRange(nextProfile.weightKg, 30, 300),
      trainingDaysPerWeek: inRange(nextProfile.trainingDaysPerWeek, 0, 14),
      allergies: nextProfile.allergies.trim().slice(0, 240),
      avoidedFoods: nextProfile.avoidedFoods.trim().slice(0, 240),
      hardHabit: nextProfile.hardHabit.trim().slice(0, 240),
      injuries: nextProfile.injuries.trim().slice(0, 240),
    };
    const safeCheckIn = {
      ...checkIn,
      sleepHours: inRange(checkIn.sleepHours, 0, 16),
      energy: inRange(checkIn.energy, 1, 5),
      stress: inRange(checkIn.stress, 1, 5),
      availableMinutes: inRange(checkIn.availableMinutes, 0, 240),
    };
    const baseline = generateRulePlan(persistedProfile, safeCheckIn);
    await Promise.all([storage.saveProfile(persistedProfile), storage.saveCheckIn(safeCheckIn), storage.savePlan(baseline)]);
    setProfile(persistedProfile); setPlan(baseline); setStage('app'); setTab('today');
    const enhanced = await enhancePlanWithAi(persistedProfile, safeCheckIn, baseline, (event) => {
      setAiStream((prev) => {
        const current = prev ?? { phase: event.type === 'reasoning' ? 'reasoning' : 'content', reasoning: '', content: '' };
        if (event.type === 'reasoning') return { ...current, phase: 'reasoning', reasoning: current.reasoning + event.text };
        return { ...current, phase: 'content', content: current.content + event.text };
      });
    });
    setAiStream(null);
    if (enhanced.source === 'ai') { await storage.savePlan(enhanced); setPlan(enhanced); }
  };
  // Only reveal feedback changes after IndexedDB commits, so a refresh can never
  // show a state that looked saved but was still in flight.
  const updatePlan = async (nextPlan: DailyPlan) => { await storage.savePlan(nextPlan); setPlan(nextPlan); };
  const clearAll = async () => { await storage.clearAll(); setProfile(emptyProfile()); setPlan(null); setInitialStep(0); setStage('welcome'); };

  if (stage === 'loading') return <main class="loading"><span class="brand-dot" /><p>正在读取本地档案…</p></main>;
  if (stage === 'welcome') return <Welcome onStart={() => { setProfile(emptyProfile()); setInitialStep(0); setStage('onboarding'); }} />;
  if (stage === 'onboarding') return <Onboarding initialProfile={profile} initialStep={initialStep} onDone={finishOnboarding} onCancel={initialStep === 0 ? () => setStage(plan ? 'app' : 'welcome') : undefined} />;
  if (!planForViews) return null;

  return <div class="app-shell">
    {tab === 'today' && <TodayView plan={planForViews} onUpdate={updatePlan} aiStream={aiStream} />}
    {tab === 'analysis' && <AnalysisView plan={planForViews} profile={profile} />}
    {tab === 'store' && <StoreView />}
    {tab === 'me' && <MeView profile={profile} onEdit={() => { setInitialStep(0); setStage('onboarding'); }} onClear={clearAll} />}
    <BottomNav tab={tab} onChange={setTab} />
  </div>;
}
