import { expect, test, type Page } from '@playwright/test';

const runtimeErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
});

test.afterEach(async ({ page }) => {
  expect(runtimeErrors.get(page) ?? []).toEqual([]);
});

async function begin(page: Page, goal: '提升精力' | '轻松减脂' = '提升精力') {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /只做三件/ })).toBeVisible();
  await page.getByRole('button', { name: /开始我的今日计划/ }).click();
  await page.getByRole('button', { name: new RegExp(goal) }).click();
  await page.getByRole('button', { name: /^继续/ }).click();

  await page.getByLabel('年龄段').selectOption('25-34');
  await page.getByRole('button', { name: '女性', exact: true }).click();
  await page.getByLabel(/身高/).fill('165');
  await page.getByLabel(/体重/).fill('62');
  await page.getByRole('button', { name: /^继续/ }).click();

  await page.getByRole('button', { name: '轻量活动', exact: true }).click();
  await page.getByLabel(/每周通常训练/).fill('2');
  await page.getByRole('button', { name: /^继续/ }).click();

  await page.getByLabel('饮食方式').selectOption('omnivore');
  await page.getByLabel(/食物过敏/).fill('花生');
  await page.getByRole('button', { name: /^继续/ }).click();
}

async function finishGeneralCheckIn(page: Page) {
  await page.getByRole('button', { name: '没有', exact: true }).click();
  await page.getByLabel('孕哺状态').selectOption('none');
  await page.getByRole('button', { name: /^继续/ }).click();
  await page.getByLabel(/昨晚睡了多久/).fill('5.5');
  await page.locator('.field-group').filter({ hasText: '今天精力' }).getByRole('button', { name: '2', exact: true }).click();
  await page.locator('.field-group').filter({ hasText: '今天压力' }).getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: '20 分', exact: true }).click();
  await page.getByRole('button', { name: /看看今天最值得做什么/ }).click();
  await expect(page.getByRole('heading', { name: '今天，做好这三件事' })).toBeVisible();
}

test('首次引导生成三条计划，交互状态刷新后仍保留', async ({ page }) => {
  await begin(page);
  await finishGeneralCheckIn(page);

  const cards = page.locator('.action-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('根据你的体重 62 kg');
  await expect(cards.nth(1)).toContainText('轻松');
  await expect(cards.nth(2)).toContainText('昨晚睡了 5.5 小时');

  await cards.nth(0).getByRole('button', { name: '✓ 完成' }).click();
  const originalMovement = await cards.nth(1).getByRole('heading').textContent();
  await cards.nth(1).getByRole('button', { name: '换一个' }).click();
  await expect(cards.nth(1).getByRole('heading')).not.toHaveText(originalMovement ?? '');

  await page.reload();
  await expect(page.locator('.action-card').nth(0)).toContainText('已完成');
  await expect(page.locator('.action-card').nth(1).getByRole('heading')).not.toHaveText(originalMovement ?? '');

  await page.getByRole('button', { name: /健康分析/ }).click();
  await expect(page.getByRole('heading', { name: '你的基础概览' })).toBeVisible();
  await expect(page.locator('.metric-grid')).toContainText('22.8');
  await expect(page.locator('.metric-grid')).toContainText('75–100');
});

test('次日返回时保留档案并只要求新签到', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-08-25T08:00:00+08:00') });
  await begin(page);
  await finishGeneralCheckIn(page);

  await page.clock.setFixedTime(new Date('2026-08-26T08:00:00+08:00'));
  await page.reload();
  await expect(page.getByText('6/6', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '今天状态如何' })).toBeVisible();
  await expect(page.getByLabel(/昨晚睡了多久/)).toHaveValue('');
  await page.getByLabel(/昨晚睡了多久/).fill('7.2');
  await page.getByRole('button', { name: /看看今天最值得做什么/ }).click();
  await expect(page.getByRole('heading', { name: '今天，做好这三件事' })).toBeVisible();
  await expect(page.locator('.action-card').nth(0)).toContainText('根据你的体重 62 kg');
});

test('高风险筛查关闭营养目标并保持温和建议', async ({ page }) => {
  await begin(page, '轻松减脂');
  await page.getByRole('button', { name: /肾脏疾病/ }).click();
  await page.getByRole('button', { name: '有', exact: true }).click();
  await page.getByLabel('孕哺状态').selectOption('none');
  await page.getByRole('button', { name: /^继续/ }).click();
  await page.getByLabel(/昨晚睡了多久/).fill('7');
  await page.locator('.field-group').filter({ hasText: '今天精力' }).getByRole('button', { name: '4', exact: true }).click();
  await page.locator('.field-group').filter({ hasText: '今天压力' }).getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: '30 分', exact: true }).click();
  await page.getByRole('button', { name: /看看今天最值得做什么/ }).click();

  await expect(page.locator('.warning')).toContainText('不提供热量目标、蛋白质目标或补剂剂量');
  await expect(page.locator('.action-card').nth(0)).toContainText('温和');
  await expect(page.locator('.action-card').nth(1)).toContainText('轻松');
  await page.getByRole('button', { name: /健康分析/ }).click();
  const proteinMetric = page.locator('.metric-grid article').filter({ hasText: '蛋白质' });
  const energyMetric = page.locator('.metric-grid article').filter({ hasText: '能量目标' });
  await expect(proteinMetric.locator('strong')).toHaveText('—');
  await expect(energyMetric.locator('strong')).toHaveText('—');
  await expect(page.getByText('当前为安全模式')).toBeVisible();
});

test('本地数据可以导出并彻底清空', async ({ page }) => {
  await begin(page);
  await finishGeneralCheckIn(page);
  await page.getByRole('button', { name: /我的/ }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /导出本地数据/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^health-chat-export-\d{4}-\d{2}-\d{2}\.json$/);

  await page.getByRole('button', { name: /清空这台设备上的全部数据/ }).click();
  await expect(page.getByText('确定彻底清空？')).toBeVisible();
  await page.getByRole('button', { name: '确认清空' }).click();
  await expect(page.getByRole('heading', { name: /只做三件/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /开始我的今日计划/ })).toBeVisible();
});
