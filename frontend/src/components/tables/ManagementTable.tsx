import type { ReactNode } from "react";

type ManagementTableProps = {
    headers: ReactNode;
    children: ReactNode;
    minWidth?: string;
};

export const ManagementTable = ({ headers, children, minWidth = "min-w-[760px]" }: ManagementTableProps) => (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className={`w-full ${minWidth} text-left text-sm`}>
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {headers}
            </thead>
            <tbody className="divide-y divide-slate-100">{children}</tbody>
        </table>
    </div>
);
