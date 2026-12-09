import { useState } from "react";
import { getSectionsForStrand } from "../../utils/studentSections";

type AttendanceFilterProps = {
    onClose: () => void;
    selectedStrands: string[];
    selectedSections: string[];
    onApply: (strands: string[], sections: string[]) => void;
};

const strands = ["ICT", "HRCTO", "GAS", "AAD", "HUMSS", "ABM", "STEM"];

export const AttendanceFilterOptions = ({ onClose, selectedStrands, selectedSections, onApply }: AttendanceFilterProps) => {
    const [draftStrands, setDraftStrands] = useState(selectedStrands);
    const [draftSections, setDraftSections] = useState(selectedSections);
    const toggleStrand = (strand: string) => {
        const next = draftStrands.includes(strand)
            ? draftStrands.filter((value) => value !== strand)
            : [...draftStrands, strand];
        setDraftStrands(next);
        const prefixes = new Set(next.map((value) => `${value}|`));
        setDraftSections((current) => current.filter((section) => [...prefixes].some((prefix) => section.startsWith(prefix))));
    };

    const toggleSection = (section: string) => setDraftSections((current) =>
        current.includes(section) ? current.filter((value) => value !== section) : [...current, section]);

    const clear = () => {
        setDraftStrands([]);
        setDraftSections([]);
        onApply([], []);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/30 p-4" role="presentation" onClick={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="attendance-filter-title" onClick={(event) => event.stopPropagation()} className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="attendance-filter-title" className="text-lg font-bold text-slate-950">Attendance filters</h2>
                        <p className="mt-1 text-sm text-slate-600">Choose any combination of strands and their sections.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close filters" className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100">×</button>
                </div>
                <fieldset className="mt-5">
                    <legend className="text-sm font-semibold text-slate-800">Strands</legend>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {strands.map((strand) => <label key={strand} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                            <input type="checkbox" checked={draftStrands.includes(strand)} onChange={() => toggleStrand(strand)} className="accent-slate-900" />
                            {strand}
                        </label>)}
                    </div>
                </fieldset>
                <fieldset className="mt-5">
                    <legend className="text-sm font-semibold text-slate-800">Sections</legend>
                    {draftStrands.length === 0 ? <p className="mt-2 text-sm text-slate-500">Select one or more strands first.</p> : (
                        <div className="mt-2 max-h-52 space-y-3 overflow-y-auto">
                            {draftStrands.map((strand) => <div key={strand}>
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{strand}</h3>
                                <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {getSectionsForStrand(strand).map((section) => {
                                        const value = `${strand}|${section}`;
                                        return <label key={value} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                                            <input type="checkbox" checked={draftSections.includes(value)} onChange={() => toggleSection(value)} className="accent-slate-900" />
                                            {section}
                                        </label>;
                                    })}
                                </div>
                            </div>)}
                        </div>
                    )}
                </fieldset>
                <div className="mt-6 flex flex-wrap justify-between gap-2">
                    <button type="button" onClick={clear} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear filters</button>
                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                        <button type="button" onClick={() => { onApply(draftStrands, draftSections); onClose(); }} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Apply filters</button>
                    </div>
                </div>
            </section>
        </div>
    );
};
