async function test() {
  const url = `https://api.iconify.design/search?query=crescent+moon&limit=1`;
  const res = await fetch(url);
  const data = await res.json();
  console.log(data);
}
test();
