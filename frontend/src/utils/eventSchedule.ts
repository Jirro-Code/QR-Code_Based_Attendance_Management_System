const getManilaParts = (date: Date) => new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(date).reduce<Record<string, string>>((parts, part) => {
        parts[part.type] = part.value;
        return parts;
    }, {});

export const getManilaDate = (date = new Date()) => {
    const parts = getManilaParts(date);
    return `${parts.year}-${parts.month}-${parts.day}`;
};

export const getManilaTime = (date = new Date()) => {
    const parts = getManilaParts(date);
    return `${parts.hour}:${parts.minute}`;
};

export const isValidEventDuration = (startTime: string, endTime: string) => {
    const toMinutes = (time: string) => {
        const [hour, minute] = time.slice(0, 5).split(":").map(Number);
        return hour * 60 + minute;
    };
    return toMinutes(endTime) - toMinutes(startTime) >= 60;
};

export const getMinimumEventEndTime = (startTime: string) => {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d/.test(startTime)) return undefined;
    const [hour, minute] = startTime.slice(0, 5).split(":").map(Number);
    const endMinutes = hour * 60 + minute + 60;
    if (endMinutes > 23 * 60 + 59) return undefined;
    return `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
};

export const isEventOngoing = (
    event: {
        eventDate?: string;
        eventStartTime?: string | null;
        eventEndTime?: string | null;
        endedAt?: string | null;
        isArchived?: boolean;
    },
    now = new Date(),
) => {
    if (event.isArchived || event.endedAt || !event.eventDate || !event.eventStartTime || !event.eventEndTime) return false;
    const currentMinute = `${getManilaDate(now)}T${getManilaTime(now)}`;
    return `${event.eventDate}T${event.eventStartTime.slice(0, 5)}` <= currentMinute
        && currentMinute < `${event.eventDate}T${event.eventEndTime.slice(0, 5)}`;
};

export const isFutureManilaSchedule = (eventDate: string, eventStartTime: string, now = new Date()) => {
    const parts = getManilaParts(now);
    const currentMinute = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
    return `${eventDate}T${eventStartTime.slice(0, 5)}` > currentMinute;
};
