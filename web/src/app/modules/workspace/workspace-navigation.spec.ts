import { navigationFor } from './workspace-navigation';

describe('Workspace navigation', () => {
  const oversight = ['Overview', 'Attendance', 'People', 'Follow-up'];
  const admin = [
    'identity.invitations.read',
    'people.reference_data.manage',
    'attendance.service_types.read',
  ];
  const configuration = ['Invitations', 'Reference data', 'Service configuration'];
  it.each([
    { permissions: admin, labels: configuration },
    { permissions: ['attendance.check_ins.read'], labels: oversight },
    { permissions: ['attendance.check_ins.record'], labels: ['Check-in', 'My check-ins'] },
    {
      permissions: ['attendance.check_ins.record', 'attendance.reversals.request_own'],
      labels: ['Check-in', 'My check-ins'],
    },
    { permissions: ['attendance.check_ins.reconcile'], labels: ['Follow-up'] },
    { permissions: ['leadership', 'admin'], labels: [] },
    {
      permissions: ['attendance.check_ins.read', ...admin],
      labels: [...oversight, ...configuration],
    },
  ])('uses effective permissions for $permissions', ({ permissions, labels }) => {
    expect(navigationFor(permissions).map((item) => item.label)).toEqual(labels);
  });
});
