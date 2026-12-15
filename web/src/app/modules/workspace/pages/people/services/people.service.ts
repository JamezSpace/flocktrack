import { Service, signal } from '@angular/core';
import type { NewPeopleMember, PeopleMember } from '../models/people-member.model';

const memberIdPrefix = 'FVCU-';

function joinedDate(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

const sampleMembers: readonly PeopleMember[] = [
  {
    id: 'FVCU-0842',
    name: 'Oluwaseun Adeyemi',
    phone: '+234 000 000 0842',
    classification: 'Worker',
    unit: 'Bible Study Unit',
    status: 'Active',
    joinedOn: joinedDate(365),
  },
  {
    id: 'FVCU-0917',
    name: 'Blessing Eze',
    phone: '+234 000 000 0917',
    classification: 'Member',
    unit: 'General',
    status: 'Active',
    joinedOn: joinedDate(64),
  },
  {
    id: 'FVCU-0765',
    name: 'John Olaniyan',
    phone: '+234 000 000 0765',
    classification: 'Worker',
    unit: 'Intercession',
    status: 'Active',
    joinedOn: joinedDate(412),
  },
  {
    id: 'FVCU-1024',
    name: 'Aisha Ibrahim',
    phone: '+234 000 000 1024',
    classification: 'Member',
    unit: 'General',
    status: 'Active',
    joinedOn: joinedDate(12),
  },
  {
    id: 'FVCU-0981',
    name: 'Daniel Tunde',
    phone: '+234 000 000 0981',
    classification: 'Member',
    unit: 'General',
    status: 'Inactive',
    joinedOn: joinedDate(180),
  },
  {
    id: 'FVCU-0731',
    name: 'Grace Nwosu',
    phone: '+234 000 000 0731',
    classification: 'Leader',
    unit: 'Bible Study Unit',
    status: 'Active',
    joinedOn: joinedDate(485),
  },
  {
    id: 'FVCU-1041',
    name: 'Samuel Mensah',
    phone: '+234 000 000 1041',
    classification: 'Member',
    unit: 'General',
    status: 'Active',
    joinedOn: joinedDate(8),
  },
  {
    id: 'FVCU-0902',
    name: 'Esther Okafor',
    phone: '+234 000 000 0902',
    classification: 'Leader',
    unit: 'Hospitality',
    status: 'Active',
    joinedOn: joinedDate(291),
  },
  {
    id: 'FVCU-1033',
    name: 'David Balogun',
    phone: '+234 000 000 1033',
    classification: 'Worker',
    unit: 'Media',
    status: 'Active',
    joinedOn: joinedDate(19),
  },
  {
    id: 'FVCU-0964',
    name: 'Miriam Bello',
    phone: '+234 000 000 0964',
    classification: 'Member',
    unit: 'General',
    status: 'Inactive',
    joinedOn: joinedDate(211),
  },
  {
    id: 'FVCU-1008',
    name: 'Joshua Udo',
    phone: '+234 000 000 1008',
    classification: 'Worker',
    unit: 'Hospitality',
    status: 'Active',
    joinedOn: joinedDate(94),
  },
  {
    id: 'FVCU-1039',
    name: 'Ruth Afolabi',
    phone: '+234 000 000 1039',
    classification: 'Member',
    unit: 'Intercession',
    status: 'Active',
    joinedOn: joinedDate(13),
  },
];

@Service()
export class PeopleService {
  private readonly memberState = signal(sampleMembers);
  readonly members = this.memberState.asReadonly();

  private nextMemberNumber =
    Math.max(0, ...sampleMembers.map(({ id }) => Number(id.slice(memberIdPrefix.length)))) + 1;

  addMember(member: NewPeopleMember): PeopleMember {
    const addedMember: PeopleMember = {
      ...member,
      id: `${memberIdPrefix}${String(this.nextMemberNumber).padStart(4, '0')}`,
      status: 'Active',
      joinedOn: joinedDate(0),
    };

    this.nextMemberNumber++;
    this.memberState.update((members) => [addedMember, ...members]);
    return addedMember;
  }
}
