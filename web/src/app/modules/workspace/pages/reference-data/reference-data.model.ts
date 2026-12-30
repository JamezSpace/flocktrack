interface NamedRecord {
  id: string;
  name: string;
  isActive: boolean;
}

interface Department extends NamedRecord {
  facultyId: string;
  programmeDurationYears: number;
}

interface Hall extends NamedRecord {
  residenceType: 'PUBLIC_HALL' | 'PRIVATE_HALL';
}

interface Directory {
  faculties: NamedRecord[];
  departments: Department[];
  halls: Hall[];
}

export type { Directory, NamedRecord, Department, Hall };
