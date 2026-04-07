import fs from 'fs';
async function test() {
  const url = `https://api.iconify.design/mdi/heart.svg`;
  const res = await fetch(url);
  const text = await res.text();
  const fixed = text
    .replace(/width="[^"]+"/, 'width="512"')
    .replace(/height="[^"]+"/, 'height="512"');
  console.log(fixed);
}
test();
