function argentinaParts(value: string | number | Date | null | undefined) {
 if (value == null || value === '') return null;
 const plain = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
 const date = new Date(plain ? value + 'T12:00:00Z' : value);
 if (!Number.isFinite(date.getTime())) return null;
 return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone:'America/Argentina/Buenos_Aires', year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
}
export function formatDate(value: string | number | Date | null | undefined, mode: 'date' | 'time' | 'datetime' = 'date') {
 const p=argentinaParts(value);if(!p)return '—';
 const day=p.day+'/'+p.month+'/'+p.year, time=p.hour+':'+p.minute;
 return mode==='time'?time:mode==='datetime'?day+' '+time:day;
}
