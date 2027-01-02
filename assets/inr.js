// Currency switch above the program cards. Prices are set in dollars; the rate is fetched when the page opens.
// The switch stays hidden until a rate has loaded, so without one only the dollar prices show.
(() => {
  const box = document.querySelector('#programs .cur');
  if (!box) return;
  const [dollars, rupees] = box.children;
  const prices = [...document.querySelectorAll('#programs [data-usd]')];
  const get = async (url, pick) => {
    const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
    if (!res.ok) throw new Error(res.status);
    const rate = Number(pick(await res.json()));
    if (!(rate > 50 && rate < 200)) throw new Error('unexpected rate');
    return rate;
  };
  get('https://api.frankfurter.dev/v2/rate/usd/inr', d => d.rate)
    .catch(() => get('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', d => d.usd.inr))
    .then(rate => {
      const show = inr => {
        dollars.setAttribute('aria-pressed', !inr);
        rupees.setAttribute('aria-pressed', inr);
        for (const price of prices) {
          const usd = Number(price.dataset.usd);
          price.textContent = inr ? '₹' + Math.round(usd * rate).toLocaleString('en-IN') : '$' + usd;
          price.classList.toggle('rs', inr); // smaller on phones, so the card keeps its size
        }
      };
      dollars.addEventListener('click', () => show(false));
      rupees.addEventListener('click', () => show(true));
      rupees.title = 'Today $1 = ₹' + rate.toFixed(2);
      box.classList.add('on');
    })
    .catch(() => {});
})();
