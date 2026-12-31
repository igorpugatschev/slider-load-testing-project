// scenarios/stress_convert_staged.js
import http from 'k6/http';
import { check, sleep, group, fail } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

// Загрузка пользователей
const users = new SharedArray('users', function () {
  const csv = open('../data/users.csv', 'r');
  const lines = csv.split('\n');
  const result = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    const [email, password] = lines[i].split(',');
    result.push({ email: email.trim(), password: password.trim() });
  }
  return result;
});

// Загрузка PPTX-файлов
const PPTX_FILES = {
  small: open('../data/pptx_test_files/small.pptx', 'b'),
  dummy: open('../data/pptx_test_files/dummy.pptx', 'b'),
};

const FILENAME = __ENV.PPTX_FILE || 'small';
if (!PPTX_FILES[FILENAME]) {
  throw new Error(`Unknown PPTX file: ${FILENAME}`);
}

// === НАГРУЗОЧНЫЙ ПЛАН ===
export const options = {
  stages: [
    { duration: '30s', target: 15 },   // за 30 сек → 5 пользователей
    { duration: '1m',  target: 30 },  // за 1 мин → 10
    { duration: '1m',  target: 60 },  // за 1 мин → 20
    { duration: '2m',  target: 90 },  // пик: 30 VU в течение 2 минут
    { duration: '30s', target: 0 },   // плавное завершение
  ],
  thresholds: {
    'http_req_failed': ['rate<0.02'], // до 2% ошибок
    'http_req_duration{static:true}': ['p(95)<5000'], // до 5 сек для статичных запросов
    // для /status и /convert — длительные запросы — не включаем в p(95)
    'checks': ['rate>0.95'],
  },
};

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
function login(email, password) {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(res, {
    '✅ Login: status 200': (r) => r.status === 200,
    '✅ Login: success true': (r) => r.json().success === true,
  });

  if (!res.json().success) {
    fail(`Login failed for ${email}: ${res.json().error || 'unknown'}`);
  }

  return res.json().data.access_token;
}

// === ОСНОВНОЙ СЦЕНАРИЙ ===
export default function () {
  // Выбор пользователя циклически
  const user = users[(__VU - 1) % users.length];
  if (!user) {
    fail(`No user for VU #${__VU}`);
  }

  // === 1. Авторизация ===
  let token;
  group('1. Auth', () => {
    token = login(user.email, user.password);
  });
  const authHeader = { Authorization: `Bearer ${token}` };

  // === 2. Загрузка PPTX (ТОЛЬКО ПЕРВАЯ ИТЕРАЦИЯ) ===
  if (__ITER === 0) {
    let uid;
    group(`2. Upload PPTX (${FILENAME})`, () => {
      const uploadRes = http.post(
        `${BASE_URL}/pptx_to_web/api/convert`,
        PPTX_FILES[FILENAME],
        {
          headers: {
            ...authHeader,
            'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'x-title': FILENAME,
          },
        }
      );

      check(uploadRes, {
        '✅ Upload: status 200 or 4xx': (r) => r.status === 200 || (r.status >= 400 && r.status < 500),
      });

      if (uploadRes.status !== 200) {
        console.warn(`Upload failed with status ${uploadRes.status} for ${user.email}`);
        return;
      }

      if (!uploadRes.json().success) {
        fail(`Upload rejected: ${uploadRes.json().error}`);
      }

      uid = uploadRes.json().data.uid;
    });

    if (!uid) return;

    // === 3. Опрос статуса ===
    let finalStatus = 'pending';
    group('3. Polling status', () => {
      const maxAttempts = 90; // до 90 сек (для больших файлов)
      for (let i = 0; i < maxAttempts; i++) {
        sleep(1);
        const statusRes = http.get(
          `${BASE_URL}/pptx_to_web/api/status`,
          { headers: { ...authHeader, 'x-upload-uid': uid } }
        );

        if (statusRes.status !== 200) {
          finalStatus = 'failed';
          break;
        }

        const data = statusRes.json().data;
        finalStatus = data?.status || 'pending';

        if (finalStatus === 'done') break;
        if (finalStatus === 'failed' || finalStatus === 'not-found') break;
      }

      check(null, {
        '✅ Conversion completed': () => finalStatus === 'done',
      });

      if (finalStatus !== 'done') {
        console.warn(`Conversion failed for ${user.email}`);
        return;
      }

      // === 4. Подтверждение ===
      group('4. Confirm-read', () => {
        const confirmRes = http.post(
          `${BASE_URL}/pptx_to_web/api/confirm-read`,
          null,
          { headers: { ...authHeader, 'x-upload-uid': uid } }
        );

        check(confirmRes, {
          '✅ Confirm-read: 200': (r) => r.status === 200,
          '✅ Confirm-read: success true': (r) => r.json().success === true,
        });
      });
    });
  }

  // === 5. Дашборд (повторяется) ===
  group('5. Dashboard load', () => {
    const dashRes = http.get(
      `${BASE_URL}/api/v1/dashboard/presentation?page=1&limit=12&title=my`,
      { headers: authHeader }
    );
    check(dashRes, {
      '✅ Dashboard: 200': (r) => r.status === 200,
      '✅ Dashboard: success true': (r) => r.json().success === true,
    });
  });

  // Пауза между итерациями (имитация реального поведения)
  sleep(10);
}