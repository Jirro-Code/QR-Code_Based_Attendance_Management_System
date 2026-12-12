import { MessageSquareWarning } from "lucide-react";
import { useState } from "react";
import { useScrollFunctions } from "../../../hooks/useScrollFunctions";
import type { ApplicationType } from "../../../services/applications";

type ApplicationRejectionCardProps = {
    applicantName: string;
    applicationType: ApplicationType;
    isSubmitting: boolean;
    error: string;
    onConfirm: (reason: string) => Promise<boolean>;
    onClose: () => void;
};

export const ApplicationRejectionCard = ({
    applicantName,
    applicationType,
    isSubmitting,
    error,
    onConfirm,
    onClose,
}: ApplicationRejectionCardProps) => {
    const [reason, setReason] = useState("");
    const { useDisableScroll } = useScrollFunctions();
    useDisableScroll();
    const applicationLabel = applicationType === "student" ? "Student" : "Admin";

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!reason.trim() || reason.trim().length > 2000) return;
        void onConfirm(reason.trim());
    };

    return (
        <div
            className="not-scrollable-card fixed inset-0 z-80 flex items-center justify-center bg-black/40 p-4"
            onClick={() => { if (!isSubmitting) onClose(); }}
        >
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="application-rejection-title"
                className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-white p-5 shadow-lg"
                onClick={(event) => event.stopPropagation()}
                onSubmit={handleSubmit}
            >
                <h2 id="application-rejection-title" className="flex items-center gap-2 text-base font-bold text-red-800">
                    <MessageSquareWarning size={19} /> Reject Application
                </h2>
                <p className="text-sm text-gray-700">
                    Reject <b className="font-bold text-red-800">{applicantName}</b>&apos;s {applicationLabel} application?
                </p>
                <label htmlFor="application-rejection-reason" className="text-sm font-medium text-gray-700">
                    Rejection reason <span aria-hidden="true">*</span>
                </label>
                <textarea
                    id="application-rejection-reason"
                    required
                    maxLength={2000}
                    rows={4}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    disabled={isSubmitting}
                    className="w-full resize-y rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-600"
                    placeholder="Explain what needs to be corrected."
                />
                <p className="text-right text-xs text-gray-500">{reason.length}/2000</p>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <div className="mt-1 flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="rounded border border-gray-400 bg-gray-100 px-4 py-1.5 font-bold text-gray-700 hover:bg-gray-200 disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting || !reason.trim() || reason.trim().length > 2000}
                        className="w-40 rounded bg-blue-900 px-3 py-1.5 font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-gray-500"
                    >
                        {isSubmitting ? "Rejecting..." : "Confirm Rejection"}
                    </button>
                </div>
            </form>
        </div>
    );
};
