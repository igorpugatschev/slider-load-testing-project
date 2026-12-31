// scenarios/pptx_convert_core.js
import http from 'k6/http';
import { check, sleep, group, fail } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

// Загружаем пользователей один раз (SharedArray — потокобезопасно)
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

// Загружаем файлы (только те, что будем использовать)
const PPTX_FILES = {
  small: open('../data/pptx_test_files/small.pptx', 'b'),
  dummy: open('../data/pptx_test_files/dummy.pptx', 'b'),
  medium: open('../data/pptx_test_files/medium.pptx', 'b'),
  // large: open('../data/pptx_test_files/large.pptx', 'b'), // опционально
};

// Определяем, какой файл использовать
const FILENAME = __ENV.PPTX_FILE || 'small';
if (!PPTX_FILES[FILENAME]) {
  throw new Error(`Unknown PPTX file: ${FILENAME}`);
}

// === VU OPTIONS ===
export const options = {
  vus: 5,
  duration: '3m',
  thresholds: {
    'http_req_failed': ['rate<0.02'], // до 2% ошибок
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
  // Выбираем пользователя: один на VU (циклически, если VU > пользователей)
  const user = users[__VU - 1];
  if (!user) {
    fail(`No user assigned for VU #${__VU}`);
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
        '✅ Upload: status 200': (r) => r.status === 200,
        '✅ Upload: success true': (r) => r.json().success === true,
        '✅ Upload: has uid': (r) => !!r.json().data?.uid,
      });

      if (uploadRes.status !== 200 || !uploadRes.json().success) {
        console.warn(`Upload failed for ${user.email}: status=${uploadRes.status}`);
        return;
      }

      uid = uploadRes.json().data.uid;
    });

    // === 3. Опрос статуса ===
    if (uid) {
      let finalStatus = 'pending';
      group('3. Polling status', () => {
        const maxAttempts = 60;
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

          if (finalStatus === 'done') {
            break;
          } else if (finalStatus === 'failed' || finalStatus === 'not-found') {
            break;
          }
        }

        check(null, {
          '✅ Conversion completed': () => finalStatus === 'done',
        });

        // === 4. Подтверждение ===
        if (finalStatus === 'done') {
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
        }
      });
    }
  }

  // === 5. Доп. запрос: дашборд (может повторяться) ===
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

  // === ПАУЗА МЕЖДУ ИТЕРАЦИЯМИ ===
  sleep(15); // 15 секунд между итерациями (настраивай по необходимости)
}