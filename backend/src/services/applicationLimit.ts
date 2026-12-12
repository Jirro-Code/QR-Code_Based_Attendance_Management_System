import { sql } from "drizzle-orm";
import { db } from "../db/connections.ts";
import { env } from "../../env.ts";

export const APPLICATION_SUBMISSION_LIMIT = 5;

type ApplicationTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class ApplicationSubmissionLimitError extends Error {
    readonly resetAt: Date;
    constructor(resetAt: Date) {
        super("The daily application submission limit has been reached.");
        this.resetAt = resetAt;
    }
}

const toDate = (value: Date | string) => value instanceof Date ? value : new Date(value);

export const getApplicationSubmissionLimitStatus = async (
    tx: ApplicationTransaction,
    deviceId: string,
) => {
    const result = await tx.execute<{ submissionCount: number; resetAt: Date | string; checkedAt: Date | string }>(sql`
        WITH application_day AS (
              SELECT clock_timestamp() AS checked_at
        ), bounds AS (
              SELECT checked_at,
                  date_trunc('day', checked_at AT TIME ZONE ${env.APPLICATION_TIME_ZONE}) AT TIME ZONE ${env.APPLICATION_TIME_ZONE} AS start_at,
                  (date_trunc('day', checked_at AT TIME ZONE ${env.APPLICATION_TIME_ZONE}) + interval '1 day') AT TIME ZONE ${env.APPLICATION_TIME_ZONE} AS reset_at
              FROM application_day
        )
        SELECT count(submissions.id)::int AS "submissionCount",
              bounds.reset_at AS "resetAt",
              bounds.checked_at AS "checkedAt"
        FROM bounds
        LEFT JOIN application_submissions AS submissions
              ON submissions.device_id = ${deviceId}
              AND submissions.submitted_at >= bounds.start_at
              AND submissions.submitted_at < bounds.reset_at
        GROUP BY bounds.reset_at, bounds.checked_at
    `);
    const row = result.rows[0];

    return {
        submissionCount: Number(row?.submissionCount ?? 0),
        resetAt: row ? toDate(row.resetAt) : new Date(),
        checkedAt: row ? toDate(row.checkedAt) : new Date(),
    };
};

export const formatApplicationLimitReset = (resetAt: Date) => {
    const formattedResetAt = new Intl.DateTimeFormat("en-PH", {
        timeZone: env.APPLICATION_TIME_ZONE,
        dateStyle: "long",
        timeStyle: "short",
    }).format(resetAt);
    return `${formattedResetAt} (${env.APPLICATION_TIME_ZONE})`;
};
