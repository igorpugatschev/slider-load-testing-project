#!/bin/bash
#скрипт проверки наличия тестовых данных перед запуском сценариев тестирования
#hmod +x check-data.sh
#./check-data.sh
FILES=(
  "small.pptx"
  "dummy.pptx"
  "medium.pptx"
  "large.pptx"
  "oversized.pptx"
  "corrupted_tiny.pptx"
)

MISSING=0
for file in "${FILES[@]}"; do
  if [ ! -f "data/pptx_test_files/$file" ]; then
    echo "❌ Отсутствует: $file"
    MISSING=1
  else
    echo "✅ Найден: $file"
  fi
done

if [ $MISSING -eq 1 ]; then
  echo "⚠️  Исправьте отсутствующие файлы перед запуском тестов."
  exit 1
else
  echo "✅ Все тестовые файлы на месте."
fi