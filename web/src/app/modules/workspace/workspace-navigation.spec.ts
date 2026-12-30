import { navigationFor } from './workspace-navigation';

describe('Workspace navigation', () => {
  const oversight = ['Overview', 'Attendance', 'People', 'Follow-up'];
  it.each([
    { roles: ['admin'], labels: ['Invitations', 'Reference data', 'Service configuration'] },
    { roles: ['leadership'], labels: oversight },
    { roles: ['attendance_manager'], labels: oversight },
    { roles: ['follow_up_officer'], labels: ['Follow-up'] },
    { roles: ['check_in_operator'], labels: ['Check-in'] },
    { roles: ['profile_reviewer'], labels: [] },
    {
      roles: ['leadership', 'attendance_manager', 'admin'],
      labels: [...oversight, 'Invitations', 'Reference data', 'Service configuration'],
    },
  ])('shows the correct pages for $roles', ({ roles, labels }) => {
    expect(navigationFor(roles).map((item) => item.label)).toEqual(labels);
  });
});
