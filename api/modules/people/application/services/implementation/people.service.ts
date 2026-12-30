import type { ReferenceInput } from "../../model/reference-data.service.model.ts";
import type { I_PeopleService } from "../abstraction/people.service.interface.ts";
import type { RegisterPersonInput } from "../../model/people.service.model.ts";
import type { WithPeopleTransaction } from "../../people.transaction.ts";
import type { NewPerson, ResidenceDetails } from "../../../domain/abstraction/person.domain.model.ts";
import type { I_IdentityRepository } from "../../../../identity/infrastructure/abstraction/identity.repository.interface.ts";
import { PermissionCode, type PermissionCodeType } from "../../../../identity/domain/enum/permission.enum.ts";
import { requirePermission } from "../../../../identity/application/authorization.guard.ts";
import { IdentityNotFound, translateIdentityError } from "../../../../identity/application/errors/identity.errors.ts";
import { PersonPolicy } from "../../../domain/person.policy.ts";
import { ResidenceType } from "../../../domain/enum/people.enum.ts";
import { normalizePhoneNumber } from "../../phone-number.normalizer.ts";
import { InvalidPersonRegistration, translatePeopleError, ReferenceConflict, ReferenceUnavailable } from "../../errors/people.errors.ts";

interface PeopleDependencies {
    identities: Pick<I_IdentityRepository, "findByFirebaseUid">;
    withTransaction: WithPeopleTransaction;
}

class PeopleService implements I_PeopleService {
    constructor(private readonly dependencies: PeopleDependencies) {}

    private async authorizeReferenceData(firebaseUid: string, permission: PermissionCodeType) {
        const requester = await this.dependencies.identities.findByFirebaseUid(firebaseUid)
            .catch(translateIdentityError);
        if (!requester) throw new IdentityNotFound();
        requirePermission(requester, permission);
    }

    async listReferenceData(firebaseUid: string) {
        await this.authorizeReferenceData(firebaseUid, PermissionCode.READ_PEOPLE_REFERENCE_DATA);
        return this.dependencies.withTransaction(({ referenceData }) => referenceData.list());
    }

    async saveReferenceData(input: ReferenceInput, firebaseUid: string, id?: string) {
        await this.authorizeReferenceData(firebaseUid, PermissionCode.MANAGE_PEOPLE_REFERENCE_DATA);
        try {
            const saved = await this.dependencies.withTransaction(({ referenceData }) =>
                referenceData.save(input, id));
            if (!saved) throw new ReferenceUnavailable("Record or active faculty not found.");
            return saved;
        } catch (error) {
            if (error && typeof error === "object" && "code" in error) {
                if (error.code === "23505")
                    throw new ReferenceConflict("A record with this name already exists.");
                if (error.code === "23503")
                    throw new ReferenceConflict("This record is in use and cannot be changed.");
            }
            throw error;
        }
    }

    async registerPerson(input: RegisterPersonInput, firebaseUid: string) {
        const requester = await this.dependencies.identities.findByFirebaseUid(firebaseUid)
            .catch(translateIdentityError);
        if (!requester) throw new IdentityNotFound();

        requirePermission(requester, PermissionCode.REGISTER_PERSONS);
        const person = this.prepareRegistration(input);
        const { studentProfile, residence } = person;

        try {
            return await this.dependencies.withTransaction(async ({ persons, referenceData }) => {
                if (studentProfile) {
                    const department = await referenceData.findActiveDepartmentById(studentProfile.departmentId);
                    if (!department)
                        throw new InvalidPersonRegistration("The selected department is unavailable.");

                    if (studentProfile.currentLevel > department.programmeDurationYears * 100)
                        throw new InvalidPersonRegistration("Academic level exceeds programme duration.");
                }

                if (residence.residenceType !== ResidenceType.OFF_CAMPUS) {
                    const hall = await referenceData.findActiveHallById(residence.hallId);
                    if (!hall || hall.residenceType !== residence.residenceType)
                        throw new InvalidPersonRegistration("The selected hall is invalid or unavailable.");
                }

                return persons.create(person, requester.id);
            });
        } catch (error) {
            translatePeopleError(error);
        }
    }

    private prepareRegistration(input: RegisterPersonInput): NewPerson {
        const { academic, dateOfBirth } = input;
        const firstName = input.firstName.trim();
        const lastName = input.lastName.trim();

        if (!firstName || !lastName)
            throw new InvalidPersonRegistration("First name and last name are required.");

        if (dateOfBirth !== undefined) {
            const date = new Date(dateOfBirth);
            if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateOfBirth ||
                dateOfBirth < "0001-01-01" || date.getTime() > Date.now())
                throw new InvalidPersonRegistration("A valid, non-future date of birth is required.");
        }

        if (academic.isUiStudent) {
            const level = academic.currentLevel;
            if (!Number.isInteger(level) || level < 100 || level > 32700 || level % 100 !== 0)
                throw new InvalidPersonRegistration("Invalid academic level.");
        }

        const phoneNumbers = input.phoneNumbers.map(({ phoneNumber, isPrimary }) => ({
            phoneNumber: normalizePhoneNumber(phoneNumber),
            isPrimary
        }));
        PersonPolicy.assertPhoneNumbers(phoneNumbers);

        return {
            firstName,
            middleName: input.middleName?.trim() || null,
            lastName,
            gender: input.gender,
            email: input.email?.trim().toLowerCase() || null,
            dateOfBirth: dateOfBirth ?? null,
            phoneNumbers,
            studentProfile: academic.isUiStudent ? {
                departmentId: academic.departmentId,
                currentLevel: academic.currentLevel,
                matriculationYear: academic.matriculationYear ?? null
            } : null,
            residence: this.prepareResidence(input.residence)
        };
    }

    private prepareResidence(residence: RegisterPersonInput["residence"]): ResidenceDetails {
        const address = residence.address?.trim() || null;
        const { residenceType } = residence;

        if (residenceType === ResidenceType.OFF_CAMPUS) {
            if (!address) throw new InvalidPersonRegistration("An off-campus address is required.");
            return { residenceType, hallId: null, address };
        }

        return { residenceType, hallId: residence.hallId, address };
    }
}

export default PeopleService;
