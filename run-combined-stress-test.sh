#!/bin/bash
# run-combined-stress-test.sh
#Сделай скрипт исполняемым (один раз)
#chmod +x run-combined-stress-test.sh
#Запускай
#./run-combined-stress-test.sh

# Генерируем timestamp (работает на macOS и Linux)
if [[ "$OSTYPE" == "darwin"* ]]; then
  # macOS
  TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
else
  # Linux / WSL
  TIMESTAMP=$(date -u +"%Y-%m-%d_%H-%M-%S")
fi

REPORT_DIR="reports/combined-stress_$TIMESTAMP"
mkdir -p "$REPORT_DIR"

echo "🚀 Запуск комбинированного стресс-теста..."

# Запуск с отправкой в InfluxDB
k6 run -o influxdb=http://localhost:8086/k6 scenarios/combined_stress_test.js

# Сохранение текстового отчёта
k6 run --summary-export "$REPORT_DIR/summary.json" scenarios/combined_stress_test.js

echo "✅ Тест завершён. Отчёт: $REPORT_DIR/summary.json"
echo "📊 Графики: http://localhost:3001/d/10005"