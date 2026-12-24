#!/usr/bin/env bash
# Проверка обновлений по воздуху на компьютере: настоящий сервер NUMMAZA + WebUpdater с подменёнными Android-классами.
# Нужны: JDK 17+, Node 20+, python3, curl; зависимости сервера: (cd server && npm ci).
set -euo pipefail
cd "$(dirname "$0")"
TEST=$(pwd)
ROOT=$(cd ../.. && pwd)
W=$(mktemp -d)
trap 'kill "${SRV:-0}" 2>/dev/null || true; rm -rf "$W"' EXIT
SEP=':'
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) # Git Bash на Windows: Java нужны пути вида C:/… и «;» в classpath
  SEP=';'; W=$(cygpath -m "$W"); ROOT=$(cygpath -m "$ROOT"); TEST=$(cygpath -m "$TEST");;
esac
PY=python3; command -v python3 >/dev/null 2>&1 && python3 -c '' 2>/dev/null || PY=python

# org.json (на телефоне он встроен в Android)
mkdir -p "$ROOT/android/tools"
JSON="$ROOT/android/tools/json.jar"
[ -f "$JSON" ] || curl -sSfL https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar -o "$JSON"

# «APK»: встроенная версия + список sha256 (как в android/build.sh)
mkdir -p "$W/assets/www" "$W/server-app"
cp -r "$ROOT/app/." "$W/assets/www/"
"$PY" - "$W/assets/www" > "$W/assets/www-hashes.txt" <<'PY'
import hashlib, os, sys
root = sys.argv[1]
for d, _, files in sorted(os.walk(root)):
    for f in sorted(files):
        p = os.path.join(d, f)
        print(os.path.relpath(p, root).replace(os.sep, '/'), hashlib.sha256(open(p, 'rb').read()).hexdigest())
PY

# «Сервер после деплоя»: изменён core.js и добавлен новый файл
cp -r "$ROOT/app/." "$W/server-app/"
printf '\n// OTA-MARK\n' >> "$W/server-app/js/core.js"
echo "console.log('extra')" > "$W/server-app/js/extra.js"

cat > "$W/srv.mjs" <<EOF
import { pathToFileURL } from 'node:url';
const { openDb } = await import(pathToFileURL(process.argv[2] + '/server/db.js').href);
const { createApp } = await import(pathToFileURL(process.argv[2] + '/server/app.js').href);
const db = await openDb({ pglite: true });
const s = createApp(db, { appDir: process.argv[3], apkUrl: 'https://example.com/NUMMAZA.apk', apk: { versionCode: 9, versionName: '1.9' } })
  .listen(0, '127.0.0.1', () => console.log('PORT ' + s.address().port));
EOF
node "$W/srv.mjs" "$ROOT" "$W/server-app" > "$W/srv.log" 2>&1 &
SRV=$!
for _ in $(seq 1 60); do grep -q 'PORT' "$W/srv.log" && break; sleep 0.5; done
PORT=$(grep -o 'PORT [0-9]*' "$W/srv.log" | cut -d' ' -f2) || { cat "$W/srv.log"; exit 1; }

# Сборка: подменённые Android-классы + настоящий WebUpdater
mkdir -p "$W/cls"
printf 'package kz.nummaza.app;\nfinal class BuildInfo { static final int VERSION_CODE = 3; static final String VERSION_NAME = "1.2"; }\n' > "$W/BuildInfo.java"
javac -encoding UTF-8 -nowarn -cp "$JSON" -d "$W/cls" $(find "$TEST/fake" -name '*.java') "$TEST/OtaTest.java" "$ROOT/android/src/kz/nummaza/app/WebUpdater.java" "$W/BuildInfo.java"
java -cp "$W/cls$SEP$JSON" kz.nummaza.app.OtaTest "http://127.0.0.1:$PORT" "$W/assets"

# Виджет: BankParse.java должен считать траты так же, как NZ.parsePush
cat > "$W/push.cjs" <<'JS'
const fs = require('fs'); const root = process.argv[2];
global.window = global; global.localStorage = { getItem: () => null, setItem() {} };
for (const f of ['core', 'i18n', 'parser']) (0, eval)(fs.readFileSync(root + '/app/js/' + f + '.js', 'utf8'));
const cases = [['Kaspi Gold', 'Покупка 2 500 ₸ MAGNUM. Доступно 45 000 ₸'], ['Kaspi.kz', 'Оплата 1 200,50 ₸ Yandex.Go. Остаток: 3 000 ₸'], ['Kaspi', 'Вам перевели 5 000 ₸ от Айгерим Б.'],
  ['Kaspi', 'Перевод 10 000 ₸ Ерлан К.'], ['Kaspi', 'Возврат покупки 4 000 ₸ Wildberries'], ['Kaspi', 'Покупка 3 000 ₸ Small. Зачислено 30 бонусов'], ['Kaspi', 'Код подтверждения: 1234. Сумма 5 000 ₸'],
  ['Kaspi', 'Сатып алу 1 800 ₸ Small. Қолжетімді 9 000 ₸'], ['Kaspi', 'Покупка 900 ₸ отклонена. Недостаточно средств'], ['Halyk', 'Пополнение 20 000 ₸'], ['Kaspi', 'Скидки до 50% в Магазине']];
fs.writeFileSync(process.argv[3], cases.map(([t, x]) => { const r = NZ.parsePush({ pkg: 'kz.kaspi.mobile', title: t, text: x, time: Date.now() }, {}); return [r && r.amount < 0 ? Math.round(-r.amount) : 0, t, x].join('\t'); }).join('\n'));
JS
node "$W/push.cjs" "$ROOT" "$W/push.tsv"
javac -encoding UTF-8 -nowarn -cp "$W/cls$SEP$JSON" -d "$W/cls" "$ROOT/android/src/kz/nummaza/app/BankParse.java" "$ROOT/android/src/kz/nummaza/app/WidgetData.java" "$TEST/WidgetTest.java"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$W/cls$SEP$JSON" kz.nummaza.app.WidgetTest "$W/push.tsv"


# Сервис уведомлений банка: свои заглушки, отдельная папка классов
mkdir -p "$W/cls2"
S="$ROOT/android/src/kz/nummaza/app"
javac -encoding UTF-8 -nowarn -cp "$JSON" -d "$W/cls2" $(find "$TEST/fake" "$TEST/fake-notif" -name '*.java') "$S/BankNotificationService.java" "$S/BankInbox.java" "$S/BankParse.java" "$S/WidgetData.java" "$TEST/WidgetTest.java" "$TEST/BankListenTest.java"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$W/cls2$SEP$JSON" kz.nummaza.app.BankListenTest
