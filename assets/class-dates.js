// Ticket strip on the program cards: next class date and timer, "Class is going on", then next month by itself.
// The dates are worked out from the monthly plan below, so nobody has to type them in. All times are India time.
(() => {
  const plan = {
    firstDay: 1,   // week 1 begins on the month's first Monday (0 Sunday, 1 Monday ... 6 Saturday)
    time: '',      // class time such as '20:00'. Empty: no timer, the strip counts in days only
    move: {},      // a month that does not follow the plan: '2027-04': '2027-04-12' starts April's week 1 on the 12th
    classes: {
      basics: { week: 1, days: 12 },   // week 1 and week 2, Monday to the second Friday
      advanced: { week: 2, days: 5 },  // week 2 only, Monday to Friday
    },
  };
  const DAY = 864e5, INDIA = 198e5; // India is 5 hours 30 minutes ahead of UTC, all year
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const two = n => String(n).padStart(2, '0');
  const [hour, minute] = plan.time.split(':');
  const clock = plan.time ? hour * 36e5 + minute * 6e4 : DAY; // no time set: the whole first day says "Today"

  // First day of week 1, as midnight UTC of that calendar day
  const weekOne = (year, month) => {
    const first = new Date(Date.UTC(year, month, 1));
    const moved = plan.move[`${first.getUTCFullYear()}-${two(first.getUTCMonth() + 1)}`];
    return moved ? Date.parse(moved) : +first + (plan.firstDay - first.getUTCDay() + 7) % 7 * DAY;
  };
  const words = day => { const d = new Date(day); return `${d.getUTCDate()} ${names[d.getUTCMonth()]}`; };

  // Circle timer: the biggest unit sits inside the circle, the rest runs beside it. The circle empties over 4 weeks
  const ring = s => {
    const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60], sec = two(s % 60);
    const [inside, rest] = d ? [`${d}d`, `${two(h)}:${two(m)}:${sec}`] : h ? [`${h}h`, `${two(m)}:${sec}`] : [`${m}m`, `${sec} sec`];
    return { inside, rest, arc: Math.min(100, Math.max(2, s / (28 * 864))).toFixed(1) };
  };

  // What one card should say at this moment
  const say = ({ week, days }, now) => {
    const here = now + INDIA, today = Math.floor(here / DAY) * DAY, t = new Date(here);
    const [c, after] = [-1, 0, 1, 2, 3].map(i => weekOne(t.getUTCFullYear(), t.getUTCMonth() + i) + (week - 1) * 7 * DAY)
      .filter(day => day + days * DAY > here); // the whole last day counts
    const next = words(after);
    if (c + clock <= here) return { state: 'live', small: `Next one: ${next}`, big: 'Class is going on', join: `Join the ${next} class`, close: '' };
    const wait = (c - today) / DAY, s = Math.ceil((c + clock - here) / 1000);
    return {
      state: wait === 0 ? 'last' : wait <= 7 ? 'near' : 'calm',
      small: 'Next class', big: wait === 0 ? 'Today' : words(c),
      // with a class time: a running timer. Without one: days only
      timer: plan.time ? ring(s) : null,
      label: plan.time || wait === 0 ? '' : wait === 1 ? 'Tomorrow' : 'Starts in',
      left: plan.time || wait < 2 ? '' : `${wait} days`,
      join: wait === 0 ? "Join today's class" : `Join the ${words(c)} class`,
      close: wait === 0 ? `Slots close today. Next: ${next}` : wait <= 7 ? 'Slots will close soon' : '',
    };
  };

  const strips = [...document.querySelectorAll('#programs .stub[data-class]')].map(box => {
    const card = box.closest('.card');
    const timer = document.createElement('div');
    timer.className = 't';
    timer.innerHTML = '<svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="22"/><circle cx="25" cy="25" r="22" pathLength="100" transform="rotate(-90 25 25)"/></svg><strong></strong><span>Starts in<strong></strong></span>';
    timer.hidden = true;
    box.querySelector('.b').append(timer);
    return { box, timer, one: plan.classes[box.dataset.class], join: card.querySelector('.get>a span'), close: card.querySelector('.close'),
      small: box.querySelector('.a small'), big: box.querySelector('.a b'), label: box.querySelector('.b small'), left: box.querySelector('.b b') };
  });
  const put = (el, text = '') => { if (el.textContent !== text) el.textContent = text; };
  const draw = () => {
    const now = Date.now();
    for (const s of strips) {
      const it = say(s.one, now);
      if (s.box.dataset.state !== it.state) s.box.dataset.state = it.state;
      for (const part of ['small', 'big', 'label', 'left', 'join', 'close']) put(s[part], it[part]);
      s.timer.hidden = !it.timer;
      if (it.timer) {
        const [inside, rest] = s.timer.querySelectorAll('strong');
        put(inside, it.timer.inside);
        put(rest, it.timer.rest);
        s.timer.querySelectorAll('circle')[1].setAttribute('stroke-dasharray', `${it.timer.arc} 100`);
      }
    }
  };
  draw();
  setInterval(draw, 1000);
  document.addEventListener('visibilitychange', draw);
})();
