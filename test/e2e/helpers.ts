import { expect, type Page } from '@playwright/test';
import dayjs from 'dayjs';
import 'dayjs/locale/ru.js';

// The dev server keeps meeting types in memory across tests, so each scenario
// creates its own type through the admin UI and asserts on it only.
export const uniqueName = (prefix: string) => `${prefix} ${Date.now()}`;

// Mantine labels day cells in the calendar locale (Calendar gets locale="ru"),
// so the tests mirror the same dayjs format for their targets.
export const dayLabel = (iso: string) => dayjs(iso).locale('ru').format('D MMMM YYYY');

// «Сегодня» in the UTC+3 calendar — the server's frame (ADR 0002).
const todayUtc3 = () => new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

// A calendar day shifted by whole days; noon UTC keeps it clear of DST edges.
export const addDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T12:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// The next bookable weekdays: the window starts tomorrow, weekends give no
// slots (the server omits them, the calendar disables them).
export function nextWeekdays(count: number): string[] {
  const days: string[] = [];
  let date = Date.parse(`${todayUtc3()}T12:00:00Z`);
  while (days.length < count) {
    date += 24 * 60 * 60 * 1000;
    const iso = new Date(date).toISOString().slice(0, 10);
    const weekday = new Date(`${iso}T12:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      days.push(iso);
    }
  }
  return days;
}

// The day cell, paging forward if it is in a later month. `exact` keeps a day
// from matching its neighbours: «1 декабря» is a substring of «11/21/31 декабря».
export async function revealDayCell(page: Page, iso: string) {
  const cell = page.getByRole('button', { name: dayLabel(iso), exact: true });
  const nextMonth = page.getByRole('button', { name: 'Следующий месяц' });
  // The step shows a loader while the slots load — wait for the calendar grid
  // before paging, otherwise a blind click lands in the wrong month.
  await page.locator('table button').first().waitFor({ state: 'visible' });
  for (let attempt = 0; attempt < 3 && (await cell.count()) === 0; attempt += 1) {
    await nextMonth.click();
  }
  return cell;
}

// Clicks a day cell, paging forward if it is in a later month.
export async function openDayCell(page: Page, iso: string): Promise<void> {
  await (await revealDayCell(page, iso)).click();
}

export const meetingTypeDescription = 'Короткий видеозвонок для знакомства';

// Data is seeded through the UI only — no API fixtures (docs/test-plan.md).
export async function createMeetingTypeViaUi(page: Page, name: string): Promise<void> {
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Создать тип' }).click();
  await page.getByLabel('Название').fill(name);
  await page.getByLabel('Описание').fill(meetingTypeDescription);
  await page.getByLabel('Длительность (минуты)').fill('30');
  await page.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/meeting-types\/[0-9a-f-]{36}$/);
}
