const species = ['kohaku','showa','ogon','platinum'];
export function encode({fish,special}) {
  return species.filter(id=>fish.some(f=>f.id===id)).map(id=>id[0]).join('') + (special?'n':'');
}
export function decode(value) {
  if (!/^ks?o?p?n?$/.test(value)) return null;
  return {fish:species.filter(id=>value.includes(id[0])).map(id=>({id})),special:value.endsWith('n')};
}
