import assert from 'node:assert/strict';
import path from 'node:path';
const NM = process.env.HARNESS_NODE_MODULES || path.resolve('node_modules');
const { chromium } = await import(NM + '/playwright/index.mjs');
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/opt/pw-browsers';
const URL_ = 'file://' + new URL('dist/index.html', import.meta.url).pathname;
const LINK = 'https://t.me/agent_alpha?text=Hi%2C%20I%27m%20Ada.%20Reference%3A%20DEP-2026-ABCD1234.';
const OK = (o = {}) => ({ data: { deposit_id: 7, reference: 'DEP-2026-ABCD1234', plan_name: 'Starter', amount: 500, status: 'pending', agent: { name: 'Ada Agent', link: LINK }, agent_notified: false, duplicate: false, ...o } });
const browser = await chromium.launch();
let pass = 0, fail = 0;

async function scenario(name, { initiate, blockPopups = false, fn }) {
  const ctx = await browser.newContext();
  const tgRequests = [];
  await ctx.route('https://t.me/**', (r) => { tgRequests.push(r.request().url()); r.fulfill({ contentType: 'text/html', body: '<h1>t.me stub</h1>' }); });
  const page = await ctx.newPage();
  const popups = []; ctx.on('page', (p) => popups.push(p));
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(({ initiateSrc, blockPopups }) => {
    window.__initiate = new Function('return ' + initiateSrc)();
    if (blockPopups) { window.open = () => null; }   // what a popup blocker does: window.open returns null
  }, { initiateSrc: initiate.toString(), blockPopups });
  await page.goto(URL_);
  await page.getByText('Make a Deposit').first().click();
  await page.getByRole('button', { name: /Beginner/ }).click();
  await page.getByRole('button', { name: /Conservative/ }).click();
  await page.getByPlaceholder('e.g. 500').fill('500');
  await page.locator('form button[type=submit]').click();           // "recommend" step
  try {
    await fn({ page, ctx, popups, tgRequests });
    assert.deepEqual(errors, [], 'uncaught page errors: ' + errors.join('|'));
    pass++; console.log('PASS', name);
  } catch (e) { fail++; console.log('FAIL', name, '\n   ', String(e.message).split('\n').slice(0, 3).join(' | ')); }
  await ctx.close();
}
const submitBtn = (page) => page.getByRole('button', { name: /Submit Deposit Request/ });
const calls = (page) => page.evaluate(() => window.__calls || []);

await scenario('happy path: saved as pending -> confirmation shown -> a REAL new tab is sent to the assigned agent automatically (no extra click)', {
  initiate: () => new Promise((res) => setTimeout(() => res(window.__ok), 300)),
  async fn({ page, popups, tgRequests }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    await page.getByTestId('deposit-submitted').waitFor();
    assert.match(await page.getByTestId('deposit-submitted').innerText(), /Deposit request submitted/);
    assert.match(await page.getByTestId('deposit-submitted').innerText(), /Pending/);
    assert.match(await page.getByTestId('deposit-submitted').innerText(), /being connected to Ada Agent/);
    assert.match(await page.getByTestId('deposit-submitted').innerText(), /DEP-2026-ABCD1234/);
    assert.equal(popups.length, 1, 'exactly one tab opened');
    await popups[0].waitForLoadState().catch(() => {});
    await popups[0].waitForURL(/t\.me/, { timeout: 5000 });
    assert.equal(tgRequests[0], LINK, 'the tab navigated to the agent link');
    assert.equal(await page.getByTestId('telegram-fallback').count(), 0, 'no fallback button when it opened');
    assert.equal((await calls(page)).length, 1);
    const c = (await calls(page))[0];
    assert.match(c.idempotency_key, /^[A-Za-z0-9_-]{16,64}$/); assert.equal(c.investment_plan_id, 1); assert.equal(c.amount, 500);
    assert.ok(!('user_id' in c) && !('agent' in c), 'client sends no user/agent');
    assert.ok(page.url().startsWith('file:'), 'the SSI tab did not navigate away');
  } });

await scenario('double click / repeated submission: only ONE request leaves the browser', {
  initiate: () => new Promise((res) => setTimeout(() => res(window.__ok), 400)),
  async fn({ page, popups }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Submit Deposit Request/.test(x.textContent)); b.click(); b.click(); b.click(); });
    await page.getByTestId('deposit-submitted').waitFor();
    assert.equal((await calls(page)).length, 1);
    assert.equal(popups.length, 1);
  } });

await scenario('while processing: button is disabled and shows progress', {
  initiate: () => new Promise((res) => setTimeout(() => res(window.__ok), 1500)),
  async fn({ page }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    const busy = page.getByRole('button', { name: /Submitting your request/ });
    await busy.waitFor(); assert.ok(await busy.isDisabled());
  } });

await scenario('popup BLOCKED: nothing pretends to be open; clear message + working fallback link to the same agent', {
  blockPopups: true,
  initiate: () => Promise.resolve(window.__ok),
  async fn({ page }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    await page.getByTestId('telegram-fallback').waitFor();
    const t = await page.getByTestId('deposit-submitted').innerText();
    assert.match(t, /blocked/i); assert.ok(!/should have opened/.test(t), 'must not claim it opened');
    assert.equal(await page.getByTestId('telegram-fallback').getAttribute('href'), LINK);
    assert.equal(await page.getByTestId('telegram-fallback').getAttribute('target'), '_blank');
    assert.match(await page.getByTestId('telegram-fallback').getAttribute('rel'), /noopener/);
  } });

await scenario('no agent details: deposit still saved, clear fallback message, no Telegram tab, no invented contact', {
  initiate: () => Promise.resolve(window.__ok),
  async fn({ page, popups, tgRequests }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK({ agent: null }));
    await submitBtn(page).click();
    await page.getByTestId('telegram-unavailable').waitFor();
    const t = await page.locator('body').innerText();
    assert.match(t, /could not find Telegram contact details/); assert.match(t, /DEP-2026-ABCD1234/);
    assert.ok(!/AgentlanFrank|Agent Frank|Regionalrepresentative|@/.test(t.replace(/\S+@\S+\.\S+/g, '')), 'no invented agent');
    await page.waitForTimeout(300);
    const open = popups.filter((p) => !p.isClosed());
    assert.equal(open.length, 0, 'the reserved blank tab was closed'); assert.equal(tgRequests.length, 0);
    assert.equal(await page.getByTestId('telegram-fallback').count(), 0);
  } });

await scenario('tampered/invalid link from the server is never opened', {
  initiate: () => Promise.resolve(window.__ok),
  async fn({ page, tgRequests }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK({ agent: { name: 'X', link: 'https://evil.example/agent_alpha' } }));
    await submitBtn(page).click();
    await page.getByTestId('telegram-unavailable').waitFor();
    assert.equal(tgRequests.length, 0);
  } });

await scenario('FAILED request: useful error, stays on the form, blank tab closed, no confirmation page; retry reuses the SAME key and succeeds', {
  initiate: () => (window.__n = (window.__n || 0) + 1) === 1 ? Promise.reject(Object.assign(new Error('Network Error'))) : Promise.resolve(window.__ok),
  async fn({ page, popups }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    await submitBtn(page).waitFor();                                           // back to idle
    const toasts = await page.evaluate(() => window.__toasts);
    assert.ok(toasts.some(([t, m]) => t === 'error' && /could not reach the server/.test(m) && /will not create a duplicate/.test(m)), JSON.stringify(toasts));
    assert.equal(await page.getByTestId('deposit-submitted').count(), 0);
    await page.waitForTimeout(300);
    assert.equal(popups.filter((p) => !p.isClosed()).length, 0, 'blank tab not left behind');
    await submitBtn(page).click();
    await page.getByTestId('deposit-submitted').waitFor();
    const c = await calls(page); assert.equal(c.length, 2); assert.equal(c[0].idempotency_key, c[1].idempotency_key);
  } });

await scenario('server validation error (422) is shown verbatim and nothing opens', {
  initiate: () => Promise.reject({ response: { status: 422, data: { message: 'Minimum amount for Starter is $100.00' } } }),
  async fn({ page, tgRequests }) {
    await submitBtn(page).click();
    await submitBtn(page).waitFor();
    assert.ok((await page.evaluate(() => window.__toasts)).some(([t, m]) => t === 'error' && m === 'Minimum amount for Starter is $100.00'));
    assert.equal(tgRequests.length, 0);
  } });

await scenario('confirmation page: "I\'ve Made My Payment" continues to Step 3 (proof step preserved) without re-submitting', {
  initiate: () => Promise.resolve(window.__ok),
  async fn({ page }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    await page.getByTestId('deposit-submitted').waitFor();
    await page.getByRole('button', { name: /I've Made My Payment/ }).click();
    await page.getByText('Step 3 of 3').waitFor();
    assert.equal((await calls(page)).length, 1);
  } });

await scenario('NEGATIVE CONTROL: the harness fails when an expectation is wrong', {
  initiate: () => Promise.resolve(window.__ok),
  async fn({ page }) {
    await page.evaluate((ok) => { window.__ok = ok; }, OK());
    await submitBtn(page).click();
    await page.getByTestId('deposit-submitted').waitFor();
    await assert.rejects(async () => assert.match(await page.getByTestId('deposit-submitted').innerText(), /THIS TEXT IS NOT ON THE PAGE/));
  } });

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
