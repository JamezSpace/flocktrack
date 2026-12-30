import Type, { type Static } from "typebox";
import { ResidenceType } from "../../domain/enum/people.enum.ts";

const name = Type.String({ minLength: 1, pattern: "\\S" });
const referenceParamsSchema = Type.Object({ id: Type.String({ format: "uuid" }) });

const referenceInputSchema = Type.Union([
    Type.Object({ kind: Type.Literal("faculties"), name }),
    Type.Object({
        kind: Type.Literal("departments"),
        name,
        facultyId: Type.String({ format: "uuid" }),
        programmeDurationYears: Type.Integer({ minimum: 1, maximum: 32767 })
    }),
    Type.Object({
        kind: Type.Literal("halls"),
        name,
        residenceType: Type.Union([
            Type.Literal(ResidenceType.PUBLIC_HALL),
            Type.Literal(ResidenceType.PRIVATE_HALL)
        ])
    })
]);

type ReferenceInput = Static<typeof referenceInputSchema>;

export { referenceInputSchema, referenceParamsSchema };
export type { ReferenceInput };
