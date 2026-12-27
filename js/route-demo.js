/**
 * Route demo: a truck that can be dragged along two routes through the same six stops —
 * a hand-made one and an optimised one. Live counters show distance, time, fuel and stops done.
 *
 * Markup contract (see index.html, [data-route-demo]):
 *   [data-rd-map]            the SVG map; holds [data-depot], [data-stop="id"], [data-rd-route="mode"] and [data-rd-truck]
 *   [data-rd-route]          has data-order="id id …" (visit order) and optionally data-smooth (curved road)
 *   [data-rd-range]          native range input, the accessible control (the truck is its thumb)
 *   [data-rd-mode]           buttons that switch the route
 *   [data-rd-out]            live counters: km | time | fuel | stops
 *   [data-rd-total], [data-rd-saving], [data-rd-ticks]
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const KM_FOR_SMART_ROUTE = 112;  // illustrative: length of the optimised route in km
const AVERAGE_SPEED = 48;        // km/h
const STOP_MINUTES = 6;          // minutes spent at each stop
const FUEL_PER_KM = 0.28;        // litres per km
const SAMPLES = 400;             // points used to map a pointer position to a place on the route
const RANGE_MAX = 1000;

const formatNumber = (value) => Math.round(value).toLocaleString('uk-UA');

function formatDuration(minutes) {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} хв`;
  return `${hours} год ${String(rest).padStart(2, '0')} хв`;
}

const formatClock = (minutes) => {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Catmull-Rom spline segment p1→p2 as a cubic Bézier. */
function smoothSegment(p0, p1, p2, p3) {
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
  return `C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}`;
}

export function initRouteDemo(root) {
  const svg = root.querySelector('[data-rd-map]');
  const range = root.querySelector('[data-rd-range]');
  const ticksBox = root.querySelector('[data-rd-ticks]');
  const truck = svg?.querySelector('[data-rd-truck]');
  const measurer = svg?.querySelector('#rd-measure');
  const depotEl = svg?.querySelector('[data-depot]');
  if (!svg || !range || !ticksBox || !truck || !measurer || !depotEl) return () => {};

  const modeButtons = [...root.querySelectorAll('[data-rd-mode]')];
  const out = Object.fromEntries([...root.querySelectorAll('[data-rd-out]')].map((el) => [el.dataset.rdOut, el]));
  const totalEl = root.querySelector('[data-rd-total]');
  const savingEl = root.querySelector('[data-rd-saving]');
  const controller = new AbortController();
  const { signal } = controller;

  const positionOf = (el) => {
    const { e, f } = el.transform.baseVal.consolidate().matrix;
    return [e, f];
  };

  const depot = positionOf(depotEl);
  const stops = new Map(
    [...svg.querySelectorAll('[data-stop]')].map((el) => [
      el.dataset.stop,
      { el, label: el.querySelector('text'), point: positionOf(el) },
    ]),
  );

  /* ---- build both routes ---------------------------------------------------------------- */
  const routes = {};

  svg.querySelectorAll('[data-rd-route]').forEach((group) => {
    const order = group.dataset.order.split(/\s+/);
    const smooth = group.hasAttribute('data-smooth');
    const points = [depot, ...order.map((id) => stops.get(id).point)];

    let d = `M${points[0][0]} ${points[0][1]}`;
    const stopLengths = [];
    let travelled = 0;

    for (let i = 0; i < points.length - 1; i += 1) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const segment = smooth
        ? smoothSegment(points[Math.max(i - 1, 0)], p1, p2, points[Math.min(i + 2, points.length - 1)])
        : `L${p2[0]} ${p2[1]}`;
      d += segment;

      measurer.setAttribute('d', `M${p1[0]} ${p1[1]}${segment}`);
      travelled += measurer.getTotalLength();
      stopLengths.push(travelled);
    }

    group.querySelectorAll('path').forEach((path) => path.setAttribute('d', d));
    const progressPath = group.querySelector('.rd__progress');
    progressPath.style.strokeDasharray = String(travelled);

    // a hidden path of the same shape is sampled to map pointer positions onto the route
    const probe = document.createElementNS(SVG_NS, 'path');
    probe.setAttribute('d', d);
    const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const length = (travelled * i) / SAMPLES;
      const { x, y } = probe.getPointAtLength(length);
      return { x, y, length };
    });

    routes[group.dataset.rdRoute] = {
      group,
      order,
      d,
      path: probe,
      progressPath,
      total: travelled,
      stopLengths,
      samples,
    };
  });

  const kmPerUnit = KM_FOR_SMART_ROUTE / routes.smart.total;
  const metrics = (route, length) => {
    const km = length * kmPerUnit;
    const done = route.stopLengths.filter((at) => at <= length + 0.5).length;
    const minutes = (km / AVERAGE_SPEED) * 60 + done * STOP_MINUTES;
    return { km, minutes, fuel: km * FUEL_PER_KM, done };
  };

  /* ---- state ---------------------------------------------------------------------------- */
  let mode = 'smart';
  let progress = 0; // 0…1 along the active route
  let frame = 0;

  const active = () => routes[mode];

  const rebuildTicks = () => {
    const route = active();
    ticksBox.replaceChildren(
      ...route.stopLengths.map((at) => {
        const tick = document.createElement('span');
        tick.className = 'rd__tick';
        tick.style.left = `${(at / route.total) * 100}%`;
        tick.dataset.at = String(at / route.total);
        return tick;
      }),
    );
  };

  const renderTotals = () => {
    const route = active();
    const total = metrics(route, route.total);
    totalEl.textContent = `${formatNumber(total.km)} км · ${formatDuration(total.minutes)} · ${formatNumber(total.fuel)} л палива`;

    const manual = metrics(routes.manual, routes.manual.total);
    const kmSaved = manual.km - metrics(routes.smart, routes.smart.total).km;
    const minutesSaved = manual.minutes - metrics(routes.smart, routes.smart.total).minutes;
    const fuelSaved = manual.fuel - metrics(routes.smart, routes.smart.total).fuel;
    const percent = (kmSaved / manual.km) * 100;

    if (mode === 'smart') {
      savingEl.dataset.state = 'smart';
      savingEl.textContent = `Економія: −${formatNumber(kmSaved)} км, −${formatNumber(minutesSaved)} хв, −${formatNumber(fuelSaved)} л (−${formatNumber(percent)}%)`;
    } else {
      savingEl.dataset.state = 'manual';
      savingEl.textContent = `З TransDelEx цей маршрут коротший на ${formatNumber(kmSaved)} км (−${formatNumber(percent)}%).`;
    }
  };

  const render = () => {
    frame = 0;
    const route = active();
    const length = progress * route.total;

    // truck position and heading (kept upright: it flips instead of driving upside down)
    const here = route.path.getPointAtLength(length);
    const ahead = route.path.getPointAtLength(Math.min(length + 2, route.total));
    const behind = route.path.getPointAtLength(Math.max(length - 2, 0));
    const dx = ahead.x - behind.x;
    const dy = ahead.y - behind.y;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    let flip = 1;
    if (Math.abs(dx) + Math.abs(dy) > 0.01 && (angle > 90 || angle < -90)) {
      angle += 180;
      flip = -1;
    }
    const tilt = Math.max(-18, Math.min(18, angle)) * flip;
    truck.setAttribute('transform', `translate(${here.x.toFixed(1)} ${here.y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${flip} 1)`);

    route.progressPath.style.strokeDashoffset = String(route.total - length);

    const m = metrics(route, length);
    out.km.textContent = formatNumber(m.km);
    out.time.textContent = formatClock(m.minutes);
    out.fuel.textContent = formatNumber(m.fuel);
    out.stops.textContent = String(m.done);

    route.order.forEach((id, index) => {
      stops.get(id).el.classList.toggle('is-reached', route.stopLengths[index] <= length + 0.5);
    });
    [...ticksBox.children].forEach((tick) => {
      tick.classList.toggle('is-reached', Number(tick.dataset.at) * route.total <= length + 0.5);
    });

    const value = Math.round(progress * RANGE_MAX);
    range.value = String(value);
    range.style.setProperty('--rd-progress', `${progress * 100}%`);
    range.setAttribute(
      'aria-valuetext',
      `Доставлено ${m.done} з ${route.order.length} точок, пробіг ${formatNumber(m.km)} км`,
    );
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  const setProgress = (value) => {
    progress = Math.min(1, Math.max(0, value));
    schedule();
  };

  const markTouched = () => truck.classList.remove('is-pristine');

  const setMode = (next) => {
    if (!routes[next]) return;
    mode = next;
    Object.entries(routes).forEach(([key, route]) => route.group.classList.toggle('is-active', key === mode));
    modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.rdMode === mode)));
    routes[mode].order.forEach((id, index) => {
      stops.get(id).label.textContent = String(index + 1);
    });
    // the other route's stops must not stay highlighted
    stops.forEach(({ el }) => el.classList.remove('is-reached'));
    rebuildTicks();
    renderTotals();
    schedule();
  };

  /* ---- interaction ---------------------------------------------------------------------- */
  modeButtons.forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.rdMode), { signal });
  });

  range.addEventListener(
    'input',
    () => {
      markTouched();
      setProgress(Number(range.value) / RANGE_MAX);
    },
    { signal },
  );

  const toSvgPoint = (event) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };

  // nearest sample to the pointer, searched near the current position so crossings of the route don't make the truck jump
  const progressAt = (event) => {
    const { x, y } = toSvgPoint(event);
    const route = active();
    const centre = Math.round(progress * SAMPLES);
    const reach = Math.round(SAMPLES * 0.18);
    let best = null;
    for (let i = Math.max(0, centre - reach); i <= Math.min(SAMPLES, centre + reach); i += 1) {
      const sample = route.samples[i];
      const distance = (sample.x - x) ** 2 + (sample.y - y) ** 2;
      if (!best || distance < best.distance) best = { distance, length: sample.length };
    }
    return best.length / route.total;
  };

  let dragging = false;

  truck.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      dragging = true;
      markTouched();
      truck.classList.add('is-dragging');
      truck.setPointerCapture(event.pointerId);
      event.preventDefault();
    },
    { signal },
  );

  truck.addEventListener(
    'pointermove',
    (event) => {
      if (dragging) setProgress(progressAt(event));
    },
    { signal },
  );

  const stopDragging = (event) => {
    if (!dragging) return;
    dragging = false;
    truck.classList.remove('is-dragging');
    if (truck.hasPointerCapture(event.pointerId)) truck.releasePointerCapture(event.pointerId);
  };
  truck.addEventListener('pointerup', stopDragging, { signal });
  truck.addEventListener('pointercancel', stopDragging, { signal });

  // the on-map truck is a pointer shortcut; keyboard and assistive tech use the range input above

  /* ---- start ---------------------------------------------------------------------------- */
  setMode('smart');
  render();

  return () => {
    controller.abort();
    if (frame) cancelAnimationFrame(frame);
  };
}
