import { describe, expect, it } from "vitest";
import { getEventOfficerAccess, getOfficerEventAccessState, type OfficerEventSchedule } from "../src/services/officerAccess.ts";

const schedule: OfficerEventSchedule = {
    id: "event-1",
    eventName: "Access Boundary Test",
    eventDate: "2026-12-10",
    eventStartTime: "15:00:00",
    eventEndTime: "16:00:00",
    lateTime: "15:00:00",
    eventLocation: "Test Location",
    endedAt: null,
    isArchived: false,
};

describe("attendance officer schedule access", () => {
    it("opens exactly one hour before an event in Philippine time and closes at its end", () => {
        const accessStart = new Date("2026-12-10T06:00:00.000Z");
        expect(getEventOfficerAccess(schedule, new Date(accessStart.getTime() - 1))?.isAccessible).toBe(false);
        expect(getEventOfficerAccess(schedule, accessStart)?.isAccessible).toBe(true);
        expect(getEventOfficerAccess(schedule, new Date("2026-12-10T08:00:00.000Z"))?.isAccessible).toBe(false);
    });

    it("uses an early event end and reports the next assigned access window", () => {
        const earlyEnd = new Date("2026-12-10T07:30:00.000Z");
        expect(getEventOfficerAccess({ ...schedule, endedAt: earlyEnd }, new Date("2026-12-10T07:30:00.000Z"))?.isAccessible).toBe(false);
        const state = getOfficerEventAccessState([schedule], new Date("2026-12-10T05:59:59.999Z"));
        expect(state.accessibleEvents).toHaveLength(0);
        expect(state.nextAccessAt?.toISOString()).toBe("2026-12-10T06:00:00.000Z");
    });
});
