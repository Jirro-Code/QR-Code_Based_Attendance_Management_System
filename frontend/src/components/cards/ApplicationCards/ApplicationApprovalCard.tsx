import { CircleCheck } from "lucide-react";
import { useScrollFunctions } from "../../../hooks/useScrollFunctions";
import type { ApplicationType } from "../../../services/applications";

type ApplicationApprovalCardProps = {
    applicantName: string;
    applicationType: ApplicationType;
    isSubmitting: boolean;
    error: string;
    onConfirm: () => Promise<boolean>;
    onClose: () => void;
};

export const ApplicationApprovalCard = ({
    applicantName,
    applicationType,
    isSubmitting,
    error,
    onConfirm,
    onClose,
}: ApplicationApprovalCardProps) => {
    const { useDisableScroll } = useScrollFunctions();
    useDisableScroll();
    const applicationLabel = applicationType === "student" ? "Student" : "Admin";

    return (
        <div
            className="not-scrollable-card fixed inset-0 z-80 flex items-center justify-center bg-black/40 p-4"
            onClick={() => { if (!isSubmitting) onClose(); }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="application-approval-title"
                className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-white p-5 shadow-lg"
                onClick={(event) => event.stopPropagation()}
            >
                <h2 id="application-approval-title" className="flex items-center gap-2 text-base font-bold text-blue-900">
                    <CircleCheck size={19} /> Confirm Application Approval
                </h2>
                <p className="text-sm text-gray-700">
                    Approve <b>{applicantName}</b>&apos;s {applicationLabel} application?
                </p>
                <p className="text-sm text-gray-600">
                    Approving this application will create an active {applicationLabel} account with access to AttendScan.
                </p>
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
                        type="button"
                        onClick={() => void onConfirm()}
                        disabled={isSubmitting}
                        className="w-40 rounded bg-blue-900 px-3 py-1.5 font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isSubmitting ? "Approving..." : "Confirm Approval"}
                    </button>
                </div>
            </section>
        </div>
    );
};
