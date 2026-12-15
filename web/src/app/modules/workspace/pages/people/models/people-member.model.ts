export type MemberClassification = 'Member' | 'Worker' | 'Leader';
export type MemberStatus = 'Active' | 'Inactive';

export interface PeopleMember {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly classification: MemberClassification;
  readonly unit: string;
  readonly status: MemberStatus;
  readonly joinedOn: string;
}

export type NewPeopleMember = Pick<PeopleMember, 'name' | 'phone' | 'classification' | 'unit'>;
