// The renderer is shared across language switches so preferences and motion stay in sync.
window.mountProfileShowcase = (function () {
  'use strict';

  const appearance = window.SiteAppearance;
  // Keep the homepage usable if the blog-hosted shared asset is unavailable.
  const palettes = appearance ? appearance.palettes : [
    ['mist', '雾蓝暖杏', 'Blue mist', '#F8F6F0', '#172934', '#9EC4BF', '#30667D', '#E8B58F'],
    ['cobalt', '冰川钴蓝', 'Glacier blue', '#F6F9FC', '#142B48', '#B8DEED', '#2851A4', '#8CE5DE'],
    ['celadon', '青瓷稻金', 'Celadon gold', '#F8F7EF', '#203B32', '#B8CFBC', '#366F64', '#EAC781'],
    ['rose', '胭脂月白', 'Rose ink', '#FCF7F3', '#402634', '#DEC1CB', '#8B4059', '#E7B39B'],
    ['violet', '暮紫蜜桃', 'Violet dusk', '#FAF6FA', '#332C49', '#CDC2DF', '#70619D', '#FFBA9D'],
    ['ochre', '赭石岩砂', 'Warm ochre', '#FBF6EC', '#422E26', '#E5C5A0', '#AD5F42', '#F1CC79'],
    ['graphite', '石墨银灰', 'Graphite', '#F6F6F3', '#232924', '#D5D7CE', '#626B69', '#C0CB80'],
    ['aurora', '夜航极光', 'Night aurora', '#111C2D', '#ECF2F5', '#344768', '#286E78', '#92D8B2']
  ];
  const storageKey = 'zijie-profile-palette';
  let palette = appearance ? appearance.currentPalette() : palettes.find(entry => entry[0] === 'cobalt');
  if (!appearance) {
    try {
      palette = palettes.find(entry => entry[0] === localStorage.getItem(storageKey)) || palette;
    } catch (_) { /* Storage is optional. */ }
  }
  let renderer, motionButton, paletteSelect, activeStudy = 0;
  const isPlaying = () => appearance && appearance.playing();

  function updateMotion() {
    if (!motionButton) return;
    const zh = document.documentElement.lang === 'zh-CN';
    motionButton.textContent = isPlaying() ? (zh ? '暂停流动' : 'Pause motion') : (zh ? '播放流动' : 'Play motion');
    if (renderer) renderer.sync();
  }
  if (appearance) {
    window.addEventListener('zijie:appearance', event => {
      if (event.detail === 'motion') updateMotion();
      if (event.detail !== 'palette') return;
      palette = appearance.currentPalette();
      if (paletteSelect) {
        paletteSelect.value = palette[0];
        applyPalette();
      }
    });
  }

  function applyPalette() {
    if (appearance) appearance.applyPalette();
    else {
      const style = document.documentElement.style;
      ['--paper','--ink','--wash','--deep','--glow'].forEach((key,i) => style.setProperty(key,palette[i+3]));
    }
    if (renderer) renderer.setColors();
  }
  function bindStudies(container) {
    const tabs = Array.from(container.querySelectorAll('[role=tab]'));
    const panels = container.querySelectorAll('[role=tabpanel]');
    function select(index) {
      activeStudy = index;
      tabs.forEach((tab,i) => {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        panels[i].hidden = i !== index;
      });
    }
    tabs.forEach((tab,i) => {
      tab.onclick = () => select(i);
      tab.onkeydown = event => {
        const index = { ArrowRight:(i+1)%tabs.length, ArrowLeft:(i+tabs.length-1)%tabs.length, Home:0, End:tabs.length-1 }[event.key];
        if (index === undefined) return;
        event.preventDefault(); select(index); tabs[index].focus();
      };
    });
    select(activeStudy);
    const dialog = container.querySelector('dialog');
    container.querySelectorAll('.study-zoom').forEach(button => {
      button.onclick = () => {
        const image = button.querySelector('img'), enlarged = dialog.querySelector('img');
        enlarged.src = button.dataset.full || image.src; enlarged.alt = image.alt; dialog.showModal();
      };
    });
  }
  return function mount(content, language) {
    const select = content.querySelector('.palette-select');
    if (!select) return;
    paletteSelect = select;
    const placeholder = content.querySelector('.color-field');
    if (renderer === undefined) renderer = appearance?.createColorField(placeholder, () => {
      if (motionButton) motionButton.hidden = true;
    }) || null;
    if (renderer && renderer.canvas !== placeholder) placeholder.replaceWith(renderer.canvas);
    if (!renderer) placeholder.hidden = true;
    motionButton = content.querySelector('.motion-toggle');
    motionButton.hidden = !renderer || renderer.canvas.hidden;
    motionButton.onclick = () => appearance.set('motion', isPlaying() ? 'pause' : 'play');
    palettes.forEach(entry => select.add(new Option(entry[language === 'zh' ? 1 : 2],entry[0])));
    select.value = palette[0];
    select.onchange = () => {
      if (appearance) { appearance.set('palette', select.value); return; }
      palette = palettes.find(entry => entry[0] === select.value);
      try { localStorage.setItem(storageKey, palette[0]); } catch (_) { /* Optional. */ }
      applyPalette();
    };
    applyPalette();
    updateMotion();
    bindStudies(content.querySelector('.showcase'));
  };
})();
