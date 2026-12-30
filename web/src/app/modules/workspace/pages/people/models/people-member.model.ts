export type MemberClassification = 'Visitor' | 'Member' | 'Worker' | 'Leader';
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

export interface Registration {
  firstName: string;
  lastName: string;
  phoneNumbers: { phoneNumber: string; isPrimary: true }[];
  gender: 'MALE' | 'FEMALE';
  academic:
    { isUiStudent: false } | { isUiStudent: true; departmentId: string; currentLevel: number };
  residence:
    | { residenceType: 'OFF_CAMPUS'; address: string }
    | { residenceType: 'PUBLIC_HALL' | 'PRIVATE_HALL'; hallId: string };
}
