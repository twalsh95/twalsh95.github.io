/* "Add to calendar" files (.ics, RFC 5545). Pure: builds text, no DOM.
 * Times are written as floating local time (no time zone), so 7:00 PM means 7:00 PM wherever
 * the phone is, which is what a local league wants. */

function esc(text) {
  return String(text == null ? '' : text)
    .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold lines longer than 75 octets, as the spec asks (simple char-based fold). */
function fold(line) {
  if (line.length <= 73) return line;
  const parts = [];
  let rest = line;
  parts.push(rest.slice(0, 73)); rest = rest.slice(73);
  while (rest.length) { parts.push(' ' + rest.slice(0, 72)); rest = rest.slice(72); }
  return parts.join('\r\n');
}

function stamp(date, time) {
  const d = date.replace(/-/g, '');
  const t = (time || '19:00').replace(':', '').padEnd(4, '0') + '00';
  return d + 'T' + t;
}

/** Add minutes to a YYYY-MM-DD + HH:MM, returning the same pair. */
export function addMinutes(date, time, minutes) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '19:00').split(':').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm + (minutes || 0)));
  const p = (n) => String(n).padStart(2, '0');
  return { date: `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`, time: `${p(dt.getUTCHours())}:${p(dt.getUTCMinutes())}` };
}

/** event: { id, date, time, host, location, notes, status }. leagueName: string.
 *  durationMinutes: how long a night runs. now: Date (for DTSTAMP). */
export function buildIcs(event, leagueName, durationMinutes, now) {
  const end = addMinutes(event.date, event.time, durationMinutes || 240);
  const n = now || new Date();
  const utc = n.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const title = (leagueName || 'League') + ' night' + (event.host ? ' at ' + event.host + "'s" : '');
  const desc = [event.host && 'Host: ' + event.host, event.notes].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Family League Hub//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + esc(event.id) + '@league-hub',
    'DTSTAMP:' + utc,
    'DTSTART:' + stamp(event.date, event.time),
    'DTEND:' + stamp(end.date, end.time),
    'SUMMARY:' + esc(title),
    event.location ? 'LOCATION:' + esc(event.location) : null,
    desc ? 'DESCRIPTION:' + esc(desc) : null,
    event.status === 'cancelled' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR'
  ].filter(Boolean).map(fold);
  return lines.join('\r\n') + '\r\n';
}

export function icsFilename(event) {
  return 'league-night-' + event.date + '.ics';
}
