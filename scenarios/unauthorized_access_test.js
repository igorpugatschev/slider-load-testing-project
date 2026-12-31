// scenarios/unauthorized_access_test.js
import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config.js';

export const options = {
  vus: 5,
  duration: '1m',
};

export default function () {
  // Попытка вызвать защищённые эндпоинты без токена
  const endpoints = [
    `${BASE_URL}/pptx_to_web/api/convert`,
    `${BASE_URL}/api/v1/dashboard/presentation?page=1&limit=5`,
    `${BASE_URL}/pptx_to_web/api/status`
  ];

  endpoints.forEach(url => {
    let res;
    if (url.includes('convert')) {
      // Для /convert — POST с телом
      res = http.post(url, 'fake', { headers: { 'Content-Type': 'application/json' } });
    } else {
      res = http.get(url);
    }

    check(res, {
      '🔒 Unauthorized: should return 401 or 403': (r) => r.status === 401 || r.status === 403,
    });
  });

  sleep(2);
}