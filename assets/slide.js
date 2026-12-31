// Sliding program cards: arrows, dots and arrow keys. Swiping works without this file.
(() => {
  const box = document.querySelector('#programs .slide');
  if (!box) return;
  const cards = [...box.children];
  const dots = [...document.querySelectorAll('#programs .dots button')];
  const [prev, next] = document.querySelectorAll('#programs .arrows button');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let now = 0;
  // Where the row rests for each card: first at the left, last at the right, others in the middle
  const stop = i => {
    const max = box.scrollWidth - box.clientWidth;
    if (i === 0) return 0;
    if (i === cards.length - 1) return max;
    const c = cards[i];
    return Math.min(max, c.offsetLeft - box.offsetLeft - (box.clientWidth - c.offsetWidth) / 2);
  };
  const show = () => {
    const x = box.scrollLeft;
    now = cards.reduce((best, _, i) => Math.abs(stop(i) - x) < Math.abs(stop(best) - x) ? i : best, 0);
    dots.forEach((d, i) => { d.classList.toggle('on', i === now); d.setAttribute('aria-current', i === now); });
    cards.forEach((c, i) => c.classList.toggle('on', i === now)); // the silver card shines when it arrives
    prev.disabled = now === 0;
    next.disabled = now === cards.length - 1;
  };
  const go = i => box.scrollTo({ left: stop(Math.max(0, Math.min(cards.length - 1, i))), behavior: calm.matches ? 'auto' : 'smooth' });
  prev.addEventListener('click', () => go(now - 1));
  next.addEventListener('click', () => go(now + 1));
  dots.forEach((d, i) => d.addEventListener('click', () => go(i)));
  box.addEventListener('keydown', e => {
    if (e.target !== box || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    go(now + (e.key === 'ArrowRight' ? 1 : -1));
  });
  box.addEventListener('scroll', show, { passive: true });
  addEventListener('resize', show);
  show();
})();
