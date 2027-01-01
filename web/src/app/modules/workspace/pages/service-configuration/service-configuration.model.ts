interface ServiceType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

interface Schedule {
  id: string;
  serviceTypeId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  discontinuedAt: string | null;
}

interface Occurrence {
  id: string;
  name: string;
  serviceTypeId: string;
  origin: 'LEGACY' | 'ONE_OFF' | 'RECURRING';
  status: 'SCHEDULED' | 'HISTORICAL' | 'CANCELLED' | 'SUPERSEDED';
  originalDate: string;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  openedAt: string | null;
  closedAt: string | null;
}

type Entry = ServiceType | Schedule | Occurrence;
type Action = 'create' | 'update' | 'revise' | 'discontinue' | 'reschedule' | 'cancel';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const tabs = [
  {
    key: 'service-types',
    label: 'Service types',
    singular: 'service type',
    icon: 'lucideLayers',
    description: 'Manage the different kinds of fellowship gatherings.',
    columns: ['Service type', 'Code', 'Description'],
  },
  {
    key: 'schedules',
    label: 'Recurring schedules',
    singular: 'schedule',
    icon: 'lucideCalendarClock',
    description: 'Configure when recurring fellowship services take place.',
    columns: ['Service type', 'Day', 'Time', 'Effective from'],
  },
  {
    key: 'occurrences',
    label: 'Service occurrences',
    singular: 'occurrence',
    icon: 'lucideCalendar',
    description: 'Manage scheduled services and one-off fellowship events.',
    columns: ['Service', 'Date', 'Time', 'Origin'],
  },
] as const;

const zone = 'Africa/Lagos';
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
});
const labelDate = new Intl.DateTimeFormat('en-US', { timeZone: zone, dateStyle: 'medium' });
const labelTime = new Intl.DateTimeFormat('en-US', {
  timeZone: zone,
  hour: 'numeric',
  minute: '2-digit',
});

function occurrenceTimeframe(start: Date, end: Date) {
  return (
    labelTime.format(start) +
    ' – ' +
    (localDate.format(start) === localDate.format(end) ? '' : labelDate.format(end) + ' ') +
    labelTime.format(end)
  );
}

function displayRow(entry: Entry, type: ServiceType | undefined) {
  const actions: Action[] = [];
  let cells: string[];
  let status: string;
  if ('code' in entry) {
    cells = [entry.name, entry.code, entry.description || '—'];
    status = entry.isActive ? 'Active' : 'Discontinued';
    if (entry.isActive) actions.push('update', 'discontinue');
  } else if ('weekday' in entry) {
    const time = (value: string) => labelTime.format(new Date('2000-01-01T' + value + ':00+01:00'));
    cells = [
      type?.name ?? 'Unknown service',
      weekdays[entry.weekday - 1],
      time(entry.startTime) + ' – ' + time(entry.endTime),
      labelDate.format(new Date(entry.effectiveFrom)),
    ];
    const today = localDate.format(new Date());
    status =
      entry.discontinuedAt || !type?.isActive
        ? 'Discontinued'
        : entry.effectiveUntil && entry.effectiveUntil < today
          ? 'Ended'
          : entry.effectiveFrom > today
            ? 'Upcoming'
            : 'Active';
    if (!entry.effectiveUntil && !entry.discontinuedAt && type?.isActive)
      actions.push('revise', 'discontinue');
  } else {
    const start = entry.scheduledStartAt && new Date(entry.scheduledStartAt);
    const end = entry.scheduledEndAt && new Date(entry.scheduledEndAt);
    const range = start && end ? occurrenceTimeframe(start, end) : '—';
    cells = [
      entry.name,
      labelDate.format(start || new Date(entry.originalDate)),
      range,
      { LEGACY: 'Imported', RECURRING: 'Recurring', ONE_OFF: 'One-off' }[entry.origin],
    ];
    status = entry.closedAt
      ? 'Closed'
      : entry.openedAt
        ? 'Open'
        : entry.status === 'SCHEDULED' && end && end.getTime() < Date.now()
          ? 'Elapsed'
          : entry.status[0] + entry.status.slice(1).toLowerCase();
    if (status === 'Scheduled' && start && start.getTime() > Date.now())
      actions.push('reschedule', 'cancel');
  }
  return { entry, cells, status, actions };
}

export { tabs, weekdays, localDate, localTime, occurrenceTimeframe, displayRow };
export type { ServiceType, Schedule, Occurrence, Entry, Action };
