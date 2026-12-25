import Type, { type Static } from "typebox";
import { Gender, ResidenceType } from "../../domain/enum/people.enum.ts";

const phoneNumberInputSchema = Type.Object({
    phoneNumber: Type.String({
        minLength: 1,
        maxLength: 32
    }),

    isPrimary: Type.Boolean()
}, {
    additionalProperties: false
});

const academicRegistrationSchema = Type.Union([
    Type.Object({
        isUiStudent: Type.Literal(true),

        departmentId: Type.String({
            format: "uuid"
        }),

        currentLevel: Type.Integer({
            minimum: 100,
            multipleOf: 100,
            maximum: 32700
        }),

        matriculationYear: Type.Optional(
            Type.Integer({
                minimum: 1000,
                maximum: 9999
            })
        )
    }, {
        additionalProperties: false
    }),

    Type.Object({
        isUiStudent: Type.Literal(false)
    }, {
        additionalProperties: false
    })
]);

const residenceRegistrationSchema = Type.Union([
    Type.Object({
        residenceType: Type.Union([
            Type.Literal(ResidenceType.PUBLIC_HALL),
            Type.Literal(ResidenceType.PRIVATE_HALL)
        ]),

        hallId: Type.String({
            format: "uuid"
        }),

        address: Type.Optional(
            Type.String({
                minLength: 1,
                maxLength: 500
            })
        )
    }, {
        additionalProperties: false
    }),

    Type.Object({
        residenceType: Type.Literal(
            ResidenceType.OFF_CAMPUS
        ),

        address: Type.String({
            minLength: 1,
            maxLength: 500
        })
    }, {
        additionalProperties: false
    })
]);

const registerPersonSchema = Type.Object({
    firstName: Type.String({
        minLength: 1,
        maxLength: 100
    }),

    middleName: Type.Optional(
        Type.String({
            minLength: 1,
            maxLength: 100
        })
    ),

    lastName: Type.String({
        minLength: 1,
        maxLength: 100
    }),

    gender: Type.Enum(Gender),

    email: Type.Optional(
        Type.String({
            format: "email",
            maxLength: 254
        })
    ),

    dateOfBirth: Type.Optional(
        Type.String({
            format: "date"
        })
    ),

    phoneNumbers: Type.Array(phoneNumberInputSchema, {
        minItems: 1
    }),

    academic: academicRegistrationSchema,

    residence: residenceRegistrationSchema
}, {
    additionalProperties: false
});

const registerPersonResponseSchema = Type.Object({
    id: Type.String({ format: "uuid" }),
    firstName: Type.String(),
    lastName: Type.String(),
    profileVersion: Type.String({ pattern: "^[1-9][0-9]*$" }),
    createdAt: Type.String({ format: "date-time" })
}, {
    additionalProperties: false
});

type RegisterPersonInput = Static<typeof registerPersonSchema>;
type RegisterPersonResponse = Static<typeof registerPersonResponseSchema>;

export { registerPersonSchema, registerPersonResponseSchema };
export type { RegisterPersonInput, RegisterPersonResponse };
