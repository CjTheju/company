// Rupee price on the program cards. Prices are set in dollars; the rate is fetched when the page opens.
// If no rate can be loaded, the button is removed and only the dollar price shows.
(() => {
  const boxes = [...document.querySelectorAll('#programs .inr')];
  const get = async (url, pick) => {
    const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
    if (!res.ok) throw new Error(res.status);
    const rate = Number(pick(await res.json()));
    if (!(rate > 50 && rate < 200)) throw new Error('unexpected rate');
    return rate;
  };
  get('https://api.frankfurter.dev/v2/rate/usd/inr', d => d.rate)
    .catch(() => get('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', d => d.usd.inr))
    .then(rate => boxes.forEach(box => {
      const price = box.parentNode.querySelector('[data-usd]');
      const [button, note] = box.children;
      const usd = Number(price.dataset.usd);
      let rupees = false;
      button.addEventListener('click', () => {
        rupees = !rupees;
        price.textContent = rupees ? '₹' + Math.round(usd * rate).toLocaleString('en-IN') : '$' + usd;
        price.classList.toggle('rs', rupees); // smaller on phones, so the card keeps its size
        const [from, to] = button.querySelectorAll('b');
        from.textContent = rupees ? '₹' : '$';
        to.textContent = rupees ? '$' : '₹';
        button.title = rupees ? 'See in dollars' : "See in today's INR rate";
        button.setAttribute('aria-label', button.title);
        note.textContent = rupees ? 'At $1 = ₹' + rate.toFixed(2) : '';
      });
      box.classList.add('on');
    }))
    .catch(() => boxes.forEach(box => box.remove()));
})();
