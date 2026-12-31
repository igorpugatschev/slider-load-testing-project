// scenarios/large_file_test.js
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { BASE_URL, LOGIN_EMAIL, LOGIN_PASSWORD } from '../config.js';

// Используем одного пользователя для простоты
const MEDIUM_FILE = open('../data/pptx_test_files/medium.pptx', 'b');
const LARGE_FILE = open('../data/pptx_test_files/large.pptx', 'b');

export const options = {
  vus: 3,
  duration: '5m',
  thresholds: {
    'http_req_failed': ['rate<0.05'], // допускаем немного ошибок для больших файлов
    'checks': ['rate>0.90'],
  },
};

function login() {
  const res = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }), { headers: { 'Content-Type': 'application/json' } });
  return (res.status === 200 && res.json().success) ? res.json().data.access_token : null;
}

export default function () {
  const token = login();
  if (!token) return;
  
  const authHeader = { Authorization: `Bearer ${token}` };
  const file = (__VU === 1) ? MEDIUM_FILE : LARGE_FILE;
  const filename = (__VU === 1) ? 'medium' : 'large';

  group(`Upload ${filename}`, () => {
    const res = http.post(`${BASE_URL}/pptx_to_web/api/convert`, file, {
      headers: { ...authHeader, 'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'x-title': filename }
    });

    if (res.status === 200 && res.json().success) {
      const uid = res.json().data.uid;
      let status = 'pending';
      for (let i = 0; i < 120; i++) { // до 2 минут
        sleep(1);
        const sRes = http.get(`${BASE_URL}/pptx_to_web/api/status`, { headers: { ...authHeader, 'x-upload-uid': uid } });
        if (sRes.status !== 200) break;
        status = sRes.json().data?.status;
        if (status !== 'pending' && status !== 'processing') break;
      }
      check(null, { [`✅ ${filename} conversion done`]: () => status === 'done' });
    } else {
      console.warn(`${filename} upload failed: ${res.status}`);
    }
  });

  sleep(10);
}