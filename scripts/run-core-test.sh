#!/bin/bash
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
REPORT_DIR="reports/core-test_$TIMESTAMP"
mkdir - p "$REPORT_DIR"
k6 run --env PPTX_FILE=dummy --summary-export "$REPORT_DIR/summary.json" scenarios/pptx_convert_core.js
echo "📄 Отчёт: $REPORT_DIR/summary.json"