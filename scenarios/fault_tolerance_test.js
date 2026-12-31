// scenarios/fault_tolerance_test.js
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { SharedArray } from 'k6/data';
import { BASE_URL } from '../config.js';

// === INIT STAGE ===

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

// Загружаем ВСЕ тестовые файлы — валидные и невалидные
const TEST_FILES = {
  small: open('../data/pptx_test_files/small.pptx', 'b'),
  dummy: open('../data/pptx_test_files/dummy.pptx', 'b'),
  medium: open('../data/pptx_test_files/medium.pptx', 'b'),
  large: open('../data/pptx_test_files/large.pptx', 'b'),
  oversized: open('../data/pptx_test_files/oversized.pptx', 'b'),
  corrupted_tiny: open('../data/pptx_test_files/corrupted_tiny.pptx', 'b'),
};

const FILE_KEYS = Object.keys(TEST_FILES);

// === OPTIONS ===
export const options = {
  vus: 6, // по одному файлу на VU
  duration: '2m',
  // ⚠️ НЕ ограничиваем http_req_failed — ошибки допустимы
  // ⚠️ НЕ ограничиваем время запросов — файлы до 60 МБ
  thresholds: {
    // Фокус только на жизненно важных проверках:
    'checks{type:auth}': ['rate>0.95'],          // авторизация должна работать
    'checks{type:sanity}': ['rate>0.95'],        // дашборд должен быть доступен
    // Остальные проверки (upload, status) — без строгих threshold'ов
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
    '✅ Auth: status 200': (r) => r.status === 200,
    '✅ Auth: success true': (r) => r.json().success === true,
  }, { type: 'auth' });

  if (!res.json().success) {
    return null;
  }
  return res.json().data.access_token;
}

// === ОСНОВНОЙ СЦЕНАРИЙ ===
export default function () {
  const user = users[(__VU - 1) % users.length];
  let token = login(user.email, user.password);
  if (!token) return;

  const authHeader = { Authorization: `Bearer ${token}` };

  // Каждый VU тестирует один файл
  const fileKey = FILE_KEYS[(__VU - 1) % FILE_KEYS.length];
  const pptxData = TEST_FILES[fileKey];

  group(`Testing file: ${fileKey}`, () => {
    // === 1. Загрузка файла БЕЗ ограничения таймаута ===
    const uploadRes = http.post(
      `${BASE_URL}/pptx_to_web/api/convert`,
      pptxData,
      {
        headers: {
          ...authHeader,
          'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'x-title': fileKey,
        },
        // Не устанавливаем timeout — используем значение по умолчанию (60s+)
        // k6 сам обработает долгие ответы
      }
    );

    // Логика обработки ответа
    if (uploadRes.status === 200) {
      const json = uploadRes.json();
      if (json.success === true && json.data?.uid) {
        // Успешная загрузка — ожидаем конвертацию
        const uid = json.data.uid;
        let finalStatus = 'pending';
        let attempts = 0;
        const maxAttempts = 120; // до 2 минут ожидания

        // === 2. Опрос статуса БЕЗ ограничения времени ===
        for (attempts = 0; attempts < maxAttempts; attempts++) {
          sleep(1);
          const statusRes = http.get(
            `${BASE_URL}/pptx_to_web/api/status`,
            { headers: { ...authHeader, 'x-upload-uid': uid } }
          );

          if (statusRes.status !== 200) {
            finalStatus = 'network_error';
            break;
          }

          const data = statusRes.json().data;
          finalStatus = data?.status || 'pending';

          if (finalStatus !== 'pending' && finalStatus !== 'processing') {
            break;
          }
        }

        // Для валидных файлов ожидаем 'done', для битых — 'failed'
        const isValidFile = !['oversized', 'corrupted_tiny'].includes(fileKey);
        const expectedStatus = isValidFile ? 'done' : 'failed';

        check(null, {
          [`📥 ${fileKey}: conversion result`]: () => finalStatus === expectedStatus,
        });

        // Подтверждение только при успехе
        if (finalStatus === 'done') {
          http.post(
            `${BASE_URL}/pptx_to_web/api/confirm-read`,
            null,
            { headers: { ...authHeader, 'x-upload-uid': uid } }
          );
        }
      } else {
        // Сервер вернул 200, но success=false
        console.log(`✅ ${fileKey}: rejected with success=false`);
      }
    } else if (uploadRes.status >= 400 && uploadRes.status < 500) {
      // Ожидаемые клиентские ошибки
      console.log(`✅ ${fileKey}: got expected client error ${uploadRes.status}`);
    } else {
      // Неожиданные ошибки (5xx, таймауты)
      console.warn(`⚠️ ${fileKey}: unexpected response ${uploadRes.status}`);
    }
  });

  // === 3. Санити-чек: дашборд должен работать ВСЕГДА ===
  group('Sanity check: dashboard accessibility', () => {
    const dashRes = http.get(
      `${BASE_URL}/api/v1/dashboard/presentation?page=1&limit=5&title=my`,
      { headers: authHeader }
    );
    check(dashRes, {
      '✅ Sanity: dashboard 200': (r) => r.status === 200,
      '✅ Sanity: dashboard success': (r) => r.json().success === true,
    }, { type: 'sanity' });
  });

  // Пауза между итерациями (если VU продолжит цикл)
  sleep(5);
}