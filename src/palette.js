// 花色取自常见花卉的视觉印象，按暖色、粉紫、冷色排列。
export const flowerColors = [
  ['山茶白', '#e8f0eb'], ['栀子白', '#fff4d6'], ['月见草黄', '#fff08b'], ['向日葵黄', '#f4c534'],
  ['金盏橙', '#ff982e'], ['百合橙', '#fc6833'], ['茑萝红', '#e64338'], ['彼岸红', '#e2333f'],
  ['樱花粉', '#f7d9e3'], ['荷花粉', '#f5b3c8'], ['桃花粉', '#fc95ac'], ['风铃粉', '#df86ad'],
  ['蔷薇粉', '#ed528b'], ['杜鹃红', '#d52870'], ['牡丹紫', '#b03481'], ['兰花紫', '#9c55c4'],
  ['紫藤色', '#d2b8fa'], ['薰衣草紫', '#a28ce4'], ['鸢尾紫', '#7651d6'], ['矢车菊蓝', '#547fec'],
  ['绣球蓝', '#8eb2ea'], ['勿忘我蓝', '#93d5fc'], ['绿萼梅青', '#d6ebbd'], ['绿菊色', '#abcf59'],
];

export function createPalette(form) {
  const grid = form.querySelector('.flower-swatches');
  const targets = [...form.querySelectorAll('[data-paint]')];
  const colors = [...form.querySelectorAll('input[type=color]')];
  const name = form.querySelector('#color-name');
  let active = colors[0];
  function sync() {
    const match = flowerColors.find(([, hex]) => hex === active.value);
    name.textContent = match?.[0] ?? '自定义';
    for (const input of grid.children) input.checked = input.value === active.value;
    for (const input of colors) input.parentElement.hidden = input !== active;
    for (const button of targets) {
      const input = form.querySelector('#' + button.dataset.paint);
      button.style.setProperty('--paint', input.value);
      button.setAttribute('aria-pressed', String(input === active));
    }
    grid.setAttribute('aria-label', active.getAttribute('aria-label') + '色板');
  }
  for (const button of targets) {
    button.addEventListener('click', () => {
      active = form.querySelector('#' + button.dataset.paint);
      sync();
    });
  }
  for (const [label, hex] of flowerColors) {
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'flower-swatch';
    radio.value = hex;
    radio.title = label + ' ' + hex.toUpperCase();
    radio.setAttribute('aria-label', label);
    radio.style.setProperty('--paint', hex);
    // 再次点击相同瓣尖色时也能重新开启渐变。
    radio.addEventListener('click', () => {
      active.value = hex;
      active.dispatchEvent(new Event('input', { bubbles: true }));
      active.dispatchEvent(new Event('change', { bubbles: true }));
    });
    grid.append(radio);
  }
  return { sync, resetTarget() { active = colors[0]; sync(); } };
}
