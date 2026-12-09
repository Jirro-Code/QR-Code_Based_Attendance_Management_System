import { useEffect, useState } from "react";

type TimeInput12HourProps = {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
};

const parseTime = (value: string) => {
    const match = /^(\d{2}):(\d{2})/.exec(value);
    if (!match) return { hour: "", minute: "", period: "" };
    const hour24 = Number(match[1]);
    return {
        hour: String(hour24 % 12 || 12),
        minute: match[2],
        period: hour24 >= 12 ? "PM" : "AM",
    };
};

export const TimeInput12Hour = ({ id, label, value, onChange, disabled = false }: TimeInput12HourProps) => {
    const [time, setTime] = useState(() => parseTime(value));

    useEffect(() => {
        // The parent can reset a form after submission or load a different event.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTime(parseTime(value));
    }, [value]);

    const update = (field: keyof typeof time, nextValue: string) => {
        const next = { ...time, [field]: nextValue };
        setTime(next);
        if (!next.hour || !next.minute || !next.period) {
            onChange("");
            return;
        }
        let hour24 = Number(next.hour) % 12;
        if (next.period === "PM") hour24 += 12;
        onChange(`${String(hour24).padStart(2, "0")}:${next.minute}`);
    };

    const controlClass = "h-11 min-w-0 rounded-md border border-gray-300 bg-white px-2.5 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:bg-slate-100";

    return (
        <fieldset disabled={disabled}>
            <legend className="block text-sm font-medium text-slate-800">{label}</legend>
            <div className="mt-1 grid grid-cols-[1fr_1fr_auto] gap-2">
                <select aria-label={`${label} hour`} value={time.hour} onChange={(event) => update("hour", event.target.value)} className={controlClass}>
                    <option value="">Hour</option>
                    {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                </select>
                <select aria-label={`${label} minute`} value={time.minute} onChange={(event) => update("minute", event.target.value)} className={controlClass}>
                    <option value="">Minute</option>
                    {Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, "0")).map((minute) => <option key={minute} value={minute}>{minute}</option>)}
                </select>
                <select id={id} aria-label={`${label} AM or PM`} value={time.period} onChange={(event) => update("period", event.target.value)} className={controlClass}>
                    <option value="">AM/PM</option>
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                </select>
            </div>
            <p className="mt-1 text-xs text-slate-500">{value ? `${Number(time.hour)}:${time.minute} ${time.period}` : "Choose hour, minute, and AM/PM."}</p>
        </fieldset>
    );
};
