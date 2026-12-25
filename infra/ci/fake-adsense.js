(() => {
  const fillDelayMs = 300;
  const fillAll = () => {
    const unfilled = document.documentElement.dataset.fakeAdsenseFill === 'none';
    for (const slot of document.querySelectorAll('ins.adsbygoogle:not([data-ad-status])')) {
      const { width, height } = slot.getBoundingClientRect();
      if (width === 0 || height === 0) continue;
      slot.dataset.adsbygoogleStatus = 'done';
      slot.dataset.fakeNonPersonalized = String(window.adsbygoogle.requestNonPersonalizedAds === 1);
      slot.dataset.adStatus = unfilled ? 'unfilled' : 'filled';
      if (unfilled) continue;
      const box = document.createElement('div');
      box.dataset.fakeAd = '';
      box.style.cssText = `display:block;width:${width}px;height:${height}px;background:#ccc`;
      slot.replaceChildren(box);
    }
  };
  const run = () => setTimeout(fillAll, fillDelayMs);
  const queue = Array.isArray(window.adsbygoogle) ? window.adsbygoogle : [];
  queue.forEach(run);
  queue.push = (...entries) => {
    entries.forEach(run);
    return Array.prototype.push.apply(queue, entries);
  };
  queue.loaded = true;
  window.adsbygoogle = queue;
})();
