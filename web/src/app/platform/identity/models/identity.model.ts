interface Identity {
     id: string;
     firebaseUid: string;
     firstName: string;
     lastName: string;
     email: string;
     roles: { id: string; code: string; name: string }[];
     permissions: string[];
}

export type { Identity };