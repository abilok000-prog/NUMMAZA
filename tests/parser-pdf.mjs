// Самодельные PDF разных видов через настоящий pdf.js и экран загрузки в браузере.
// Запуск: NODE_PATH=$(npm root -g) node tests/parser-pdf.mjs [index.html] [папка для скриншотов]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(here, '../app/index.html'));
const shots = process.argv[3];
if (shots) fs.mkdirSync(shots, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nz-pdf-'));
let failed = 0; let passed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name); } };
const make = (kind) => { const f = path.join(dir, (kind || 'plain') + '.pdf'); execFileSync('python3', [path.join(here, 'make_sample_pdf.py'), f, '2026-11-04', kind]); return f; };

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { window.NZ = { _fakeToday: '2026-11-04' }; });
await page.goto('file://' + root);
const read = (f) => page.evaluate(async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  try {
    const lines = await window.NZ.pdfLines(bytes);
    return { text: window.NZ.hasText(lines), txs: window.NZ.parseLines(lines, {}).txs.map((t) => t.date + '|' + t.amount + '|' + t.op + '|' + t.raw) };
  } catch (e) { return { err: e.name }; }
}, fs.readFileSync(f).toString('base64'));

const plain = await read(make(''));
ok(plain.txs.length === 88, 'обычная выписка: 88 операций');
for (const [k, name] of [['letters', 'по одной букве'], ['en', 'английская, «₸ 2,650.00»'], ['split', 'ячейки на разной высоте']]) {
  const r = await read(make(k));
  ok(JSON.stringify(r.txs) === JSON.stringify(plain.txs), name + ': операции те же, что в обычной (' + r.txs.length + ')');
}

// Ошибки — через настоящий выбор файла на экране онбординга
await page.evaluate(() => { const S = window.NZ.app.state; S.account = { name: 'Тест', login: 't@t.kz' }; S.session = true; S.profile.onboarded = true; window.NZ.save(S); location.hash = 'statements'; });
await page.reload();
await page.waitForSelector('#file', { state: 'attached' });
const upload = async (file) => { await page.setInputFiles('#file', file); await page.waitForSelector('.err-box'); return page.locator('.err-box').innerText(); };
ok(/скан или скриншот/.test(await upload(make('image'))), 'без текста: сообщение про скан');
if (shots) await page.screenshot({ path: path.join(shots, 'statement-error.png'), fullPage: true });
ok(/паролем/.test(await upload(make('password'))), 'пароль: своё сообщение');
ok(/операций в нём не нашлось/.test(await upload(make('noops'))), 'текст есть, операций нет: своё сообщение');
const buf = fs.readFileSync(path.join(dir, 'plain.pdf'));
ok(/не PDF/.test(await upload({ name: 'photo.pdf', mimeType: 'application/pdf', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]) })), 'картинка с именем .pdf: не PDF');
await page.setInputFiles('#file', { name: 'Выписка', mimeType: 'application/octet-stream', buffer: buf });
await page.waitForFunction(() => window.NZ.app.state.txs.length > 0);
ok(await page.evaluate(() => window.NZ.app.state.txs.length) === 88, 'PDF без расширения и типа загружен по содержимому');
await page.setInputFiles('#file', path.join(dir, 'letters.pdf'));
await page.waitForFunction(() => /пропустили/.test(document.body.innerText));
ok(await page.evaluate(() => window.NZ.app.state.txs.length) === 88, 'та же выписка другим файлом ничего не добавила');
ok(!errors.length, 'ошибок в консоли нет ' + errors.join('; '));
await browser.close();
fs.rmSync(dir, { recursive: true, force: true });
console.log('\nПройдено: ' + passed + ', ошибок: ' + failed);
process.exit(failed ? 1 : 0);
