import { useState } from "react";
import { type EventSpecification } from "../../services/events";

const STRANDS = ["ict", "hrcto", "gas", "humss", "abm", "stem", "aad"] as const;

export const institutionSpecification: EventSpecification = {
    institution: true,
    ict: false,
    hrcto: false,
    gas: false,
    humss: false,
    abm: false,
    stem: false,
    aad: false,
};

type StrandSelectorProps = {
    value: EventSpecification | null;
    onChange: (value: EventSpecification) => void;
    disabled?: boolean;
};

export const StrandSelector = ({ value, onChange, disabled = false }: StrandSelectorProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const current = value ?? institutionSpecification;
    const selected = STRANDS.filter((strand) => current[strand]);

    const toggleStrand = (strand: (typeof STRANDS)[number]) => {
        const next = { ...current, institution: false, [strand]: !current[strand] };
        
        onChange(STRANDS.some((key) => next[key]) ? next : institutionSpecification);
    };

    const summary = !value
        ? "Loading..."
        : current.institution
            ? "Institution (all strands)"
            : selected.map((strand) => strand.toUpperCase()).join(", ");

    const optionClassName = (checked: boolean) =>
        `flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium ${checked ? "border-blue-900 bg-blue-50 text-blue-900" : "border-gray-300 text-slate-700 hover:bg-slate-50"}`;

    return (
        <div>
            <p className="block text-sm font-medium text-slate-800">Allowed Strands</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => setIsOpen(true)} disabled={disabled || !value} className="rounded-lg border border-blue-900 px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
                    Select strands
                </button>
                <span className="text-sm text-slate-600">{summary}</span>
            </div>

            {isOpen && (
                <div onClick={() => setIsOpen(false)} className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 p-4">
                    <div role="dialog" aria-modal="true" aria-label="Select strands" onClick={(event) => event.stopPropagation()} className="w-full max-w-sm rounded-xl bg-white p-5 shadow-lg">
                        <h3 className="text-lg font-semibold text-slate-950">Select strands</h3>
                        <label className={`mt-4 ${optionClassName(current.institution)}`}>
                            <input type="checkbox" checked={current.institution} onChange={() => onChange(institutionSpecification)} />
                            Institution
                        </label>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            {STRANDS.map((strand) => (
                                <label key={strand} className={optionClassName(current[strand])}>
                                    <input type="checkbox" checked={current[strand]} onChange={() => toggleStrand(strand)} />
                                    {strand.toUpperCase()}
                                </label>
                            ))}
                        </div>
                        <div className="mt-4 flex justify-end">
                            <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};