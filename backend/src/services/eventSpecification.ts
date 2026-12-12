import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/connections.ts";
import { eventSpecification } from "../db/schema.ts";

export const specificationSchema = z.object({
    institution: z.boolean().optional(),
    ict: z.boolean().optional(),
    hrcto: z.boolean().optional(),
    gas: z.boolean().optional(),
    humss: z.boolean().optional(),
    abm: z.boolean().optional(),
    stem: z.boolean().optional(),
    aad: z.boolean().optional(),
});

type SpecificationInput = z.infer<typeof specificationSchema>;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const normalizeSpecification = (input: SpecificationInput = {}) => {
    const strands = {
        ict: input.ict ?? false,
        hrcto: input.hrcto ?? false,
        gas: input.gas ?? false,
        humss: input.humss ?? false,
        abm: input.abm ?? false,
        stem: input.stem ?? false,
        aad: input.aad ?? false,
    };

    if (input.institution || !Object.values(strands).some(Boolean)) {
        return { institution: true, ict: false, hrcto: false, gas: false, humss: false, abm: false, stem: false, aad: false };
    }
    return { institution: false, ...strands };
};

export const saveEventSpecification = async (tx: Transaction, eventId: string, input?: SpecificationInput) => {
    await tx.delete(eventSpecification).where(eq(eventSpecification.eventId, eventId));
    const [saved] = await tx.insert(eventSpecification)
        .values({ eventId, ...normalizeSpecification(input) })
        .returning();
    return saved;
};


const strandKeys = {
    ICT: "ict",
    HRCTO: "hrcto",
    GAS: "gas",
    HUMSS: "humss",
    ABM: "abm",
    STEM: "stem",
    AAD: "aad",
} as const;

export type EventStrand = keyof typeof strandKeys;

export const isStrandAllowedForEvent = async (eventId: string, strand: EventStrand) => {
    const [specification] = await db.select().from(eventSpecification)
        .where(eq(eventSpecification.eventId, eventId))
        .limit(1);
        
    if (!specification) return true;
    return specification.institution === true || specification[strandKeys[strand]] === true;
};