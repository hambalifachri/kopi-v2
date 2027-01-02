export function maskName(value) {
 const initial=String(value||'').normalize('NFKC').trim().match(/^\p{L}\p{M}*/u)?.[0];
 return initial ? initial+'***' : '';
}
export function dayWindow(now = Date.now()) {
 const day = new Date(now + 7 * 3600000).toISOString().slice(0, 10);
 const start = Date.parse(day + 'T00:00:00+07:00');
 return {day, start: new Date(start).toISOString(), end: new Date(start + 86400000).toISOString()};
}
export function publicOrders(rows) {
 return rows.filter(row => ['new','processing','completed'].includes(row.status)).flatMap(row => {
  const full = String(row.customer_name || '').normalize('NFKC').trim();
  if (/ditentukan|admin|random|^test|^uji/i.test(full) || /[0-9@/:]/.test(full)) return [];
  const name = full.replace(/[^\p{L}\p{M} '’-]/gu,'').trim().split(/\s+/)[0].slice(0,25);
  const outlet = String(row.customer_address || '').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,110);
  if (!name || !outlet || /https?:|@|\b\d{8,}\b/.test(outlet)) return [];
  const created=Date.parse(row.created_at);if(!Number.isFinite(created))return [];
  const time=new Date(created+7*3600000).toISOString().slice(11,16).replace(':','.');
  return [{name:maskName(name),outlet,time}];
 }).slice(0,20);
}
