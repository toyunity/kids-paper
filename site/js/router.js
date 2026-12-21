const WITH_PARAM = { paper: 'date', drill: 'kind', review: 'date', study: 'date', lesson: 'date', book: 'id', worksheet: 'date' };
const FIXED = ['kids', 'parent', 'setup', 'past'];

export function parseRoute(hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name, arg] = path.split('/');
  if (WITH_PARAM[name] && arg) return { name, params: { ...Object.fromEntries(new URLSearchParams(query)), [WITH_PARAM[name]]: decodeURIComponent(arg) } };
  if (FIXED.includes(name)) return { name, params: Object.fromEntries(new URLSearchParams(query)) };
  return { name: 'home', params: {} };
}
