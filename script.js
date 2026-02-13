const csvFileInput = document.getElementById('csvFile');
const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const applyFilterBtn = document.getElementById('applyFilter');
const statusEl = document.getElementById('status');

const totalSpendEl = document.getElementById('totalSpend');
const totalOrdersEl = document.getElementById('totalOrders');
const avgSpendEl = document.getElementById('avgSpend');
const uniqueItemsEl = document.getElementById('uniqueItems');

const monthlyCanvas = document.getElementById('monthlyChart');
const topItemsCanvas = document.getElementById('topItemsChart');
const weekdayCanvas = document.getElementById('weekdayChart');

let allRows = [];
let filteredRows = [];

const ITEM_KEYS = ['품목', '상품명', '상품', 'item', 'product', 'name'];
const PRICE_KEYS = ['가격', '결제금액', '금액', 'price', 'amount', 'paid'];
const DATE_KEYS = ['구매일', '주문일', '결제일', 'date', 'order_date', 'purchase_date'];

csvFileInput.addEventListener('change', onFileSelect);
applyFilterBtn.addEventListener('click', applyFilter);

function onFileSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || '');
      allRows = parseCsv(text);
      if (!allRows.length) {
        throw new Error('CSV에 데이터 행이 없습니다.');
      }

      const minDate = allRows.reduce((min, row) => (row.date < min ? row.date : min), allRows[0].date);
      const maxDate = allRows.reduce((max, row) => (row.date > max ? row.date : max), allRows[0].date);
      startDateInput.value = toDateInputValue(minDate);
      endDateInput.value = toDateInputValue(maxDate);

      applyFilter();
      statusEl.textContent = `로드 완료: ${allRows.length.toLocaleString('ko-KR')}건`;
    } catch (error) {
      statusEl.textContent = `오류: ${error.message}`;
      statusEl.style.color = '#dc2626';
      clearDashboard();
    }
  };
  reader.readAsText(file, 'utf-8');
}

function applyFilter() {
  if (!allRows.length) return;

  const start = startDateInput.value ? new Date(startDateInput.value) : new Date(-8640000000000000);
  const end = endDateInput.value ? new Date(endDateInput.value) : new Date(8640000000000000);

  filteredRows = allRows.filter(({ date }) => date >= start && date <= end);

  if (!filteredRows.length) {
    statusEl.textContent = '선택한 기간에 데이터가 없습니다.';
    clearDashboard();
    return;
  }

  statusEl.style.color = '#64748b';
  statusEl.textContent = `필터 결과: ${filteredRows.length.toLocaleString('ko-KR')}건`;

  updateStats(filteredRows);
  drawMonthlyChart(filteredRows);
  drawTopItemsChart(filteredRows);
  drawWeekdayChart(filteredRows);
}

function parseCsv(text) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('헤더와 데이터 행이 필요합니다.');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const itemIdx = findHeaderIndex(headers, ITEM_KEYS);
  const priceIdx = findHeaderIndex(headers, PRICE_KEYS);
  const dateIdx = findHeaderIndex(headers, DATE_KEYS);

  if (itemIdx === -1 || priceIdx === -1 || dateIdx === -1) {
    throw new Error('필수 컬럼을 찾지 못했습니다. (품목/가격/구매일)');
  }

  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const item = String(cols[itemIdx] || '').trim();
    const price = toPrice(cols[priceIdx]);
    const date = toDate(cols[dateIdx]);

    if (!item || Number.isNaN(price) || Number.isNaN(date.getTime())) continue;
    rows.push({ item, price, date });
  }

  return rows;
}

function splitCsvLine(line) {
  const out = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      out.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  out.push(current);
  return out;
}

function findHeaderIndex(headers, candidates) {
  return headers.findIndex((header) => candidates.some((key) => header.toLowerCase() === key.toLowerCase()));
}

function toPrice(raw) {
  return Number(String(raw || '').replace(/[^0-9.-]/g, ''));
}

function toDate(raw) {
  const normalized = String(raw || '').trim().replace(/\./g, '-').replace(/\//g, '-');
  return new Date(normalized);
}

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function updateStats(rows) {
  const totalSpend = rows.reduce((sum, row) => sum + row.price, 0);
  const totalOrders = rows.length;
  const avgSpend = totalSpend / totalOrders;
  const uniqueItems = new Set(rows.map((row) => row.item)).size;

  totalSpendEl.textContent = formatCurrency(totalSpend);
  totalOrdersEl.textContent = `${totalOrders.toLocaleString('ko-KR')}건`;
  avgSpendEl.textContent = formatCurrency(avgSpend);
  uniqueItemsEl.textContent = `${uniqueItems.toLocaleString('ko-KR')}개`;
}

function drawMonthlyChart(rows) {
  const monthlyMap = new Map();

  rows.forEach(({ date, price }) => {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, (monthlyMap.get(key) || 0) + price);
  });

  const labels = [...monthlyMap.keys()].sort();
  const values = labels.map((key) => monthlyMap.get(key));

  drawLineChart(monthlyCanvas, labels, values, {
    color: '#2563eb',
    yFormatter: formatCurrency,
  });
}

function drawTopItemsChart(rows) {
  const itemMap = new Map();

  rows.forEach(({ item, price }) => {
    itemMap.set(item, (itemMap.get(item) || 0) + price);
  });

  const sorted = [...itemMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const labels = sorted.map(([item]) => truncate(item, 12));
  const values = sorted.map(([, value]) => value);

  drawBarChart(topItemsCanvas, labels, values, {
    barColor: '#0ea5e9',
    yFormatter: formatCurrency,
  });
}

function drawWeekdayChart(rows) {
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const counts = [0, 0, 0, 0, 0, 0, 0];

  rows.forEach(({ date }) => {
    counts[date.getDay()] += 1;
  });

  drawBarChart(weekdayCanvas, weekdays, counts, {
    barColor: '#8b5cf6',
    yFormatter: (v) => `${v.toLocaleString('ko-KR')}건`,
  });
}

function drawLineChart(canvas, labels, values, options) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  if (!values.length) {
    drawEmpty(ctx, width, height);
    return;
  }

  const padding = { top: 24, right: 20, bottom: 56, left: 80 };
  const maxValue = Math.max(...values);
  const minValue = 0;
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  drawAxes(ctx, width, height, padding);

  ctx.strokeStyle = '#cbd5e1';
  ctx.fillStyle = '#64748b';
  ctx.font = '12px sans-serif';

  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartHeight * i) / 4;
    const value = maxValue - (maxValue * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillText(options.yFormatter(value), 8, y + 4);
  }

  const points = values.map((value, index) => {
    const x = padding.left + (chartWidth * index) / Math.max(values.length - 1, 1);
    const y = padding.top + chartHeight - ((value - minValue) / Math.max(maxValue - minValue, 1)) * chartHeight;
    return { x, y, label: labels[index], value };
  });

  ctx.strokeStyle = options.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  points.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  ctx.fillStyle = options.color;
  points.forEach((point) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#334155';
  ctx.font = '11px sans-serif';
  const step = Math.ceil(labels.length / 8);
  points.forEach((point, i) => {
    if (i % step !== 0 && i !== labels.length - 1) return;
    ctx.save();
    ctx.translate(point.x, height - 36);
    ctx.rotate(-0.45);
    ctx.fillText(point.label, 0, 0);
    ctx.restore();
  });
}

function drawBarChart(canvas, labels, values, options) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  if (!values.length) {
    drawEmpty(ctx, width, height);
    return;
  }

  const padding = { top: 24, right: 20, bottom: 56, left: 80 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(...values);

  drawAxes(ctx, width, height, padding);

  ctx.strokeStyle = '#cbd5e1';
  ctx.fillStyle = '#64748b';
  ctx.font = '12px sans-serif';

  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartHeight * i) / 4;
    const value = maxValue - (maxValue * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillText(options.yFormatter(value), 8, y + 4);
  }

  const barAreaWidth = chartWidth / values.length;
  const barWidth = Math.min(48, barAreaWidth * 0.7);

  values.forEach((value, i) => {
    const x = padding.left + i * barAreaWidth + (barAreaWidth - barWidth) / 2;
    const barHeight = (value / Math.max(maxValue, 1)) * chartHeight;
    const y = padding.top + chartHeight - barHeight;

    ctx.fillStyle = options.barColor;
    ctx.fillRect(x, y, barWidth, barHeight);

    ctx.fillStyle = '#334155';
    ctx.font = '11px sans-serif';
    ctx.save();
    ctx.translate(x + barWidth / 2, height - 36);
    ctx.rotate(-0.45);
    ctx.textAlign = 'right';
    ctx.fillText(labels[i], 0, 0);
    ctx.restore();
  });
}

function drawAxes(ctx, width, height, padding) {
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, height - padding.bottom);
  ctx.lineTo(width - padding.right, height - padding.bottom);
  ctx.stroke();
}

function drawEmpty(ctx, width, height) {
  ctx.fillStyle = '#64748b';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('표시할 데이터가 없습니다.', width / 2, height / 2);
}

function clearDashboard() {
  [monthlyCanvas, topItemsCanvas, weekdayCanvas].forEach((canvas) => {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawEmpty(ctx, canvas.width, canvas.height);
  });

  [totalSpendEl, totalOrdersEl, avgSpendEl, uniqueItemsEl].forEach((el) => {
    el.textContent = '-';
  });
}

function truncate(str, maxLength) {
  return str.length > maxLength ? `${str.slice(0, maxLength - 1)}…` : str;
}

function formatCurrency(value) {
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

clearDashboard();
