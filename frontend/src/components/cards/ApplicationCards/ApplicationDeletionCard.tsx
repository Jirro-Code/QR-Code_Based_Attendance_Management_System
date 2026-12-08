import { CircleAlertIcon } from "lucide-react";
import { useScrollFunctions } from "../../../hooks/useScrollFunctions";
import type { ApplicationType } from "../../../services/applications";

type ApplicationDeletionCardProps = {
    applicantName: string;
    applicationType: ApplicationType;
    isSubmitting: boolean;
    error: string;
    onConfirm: () => Promise<boolean>;
    onClose: () => void;
};

export const ApplicationDeletionCard = ({
    applicantName,
    applicationType,
    isSubmitting,
    error,
    onConfirm,
    onClose,
}: ApplicationDeletionCardProps) => {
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
                aria-labelledby="application-deletion-title"
                className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-white p-5 shadow-lg"
                onClick={(event) => event.stopPropagation()}
            >
                <h2 id="application-deletion-title" className="flex items-center gap-2 text-base font-bold text-red-900">
                    <CircleAlertIcon size={19} /> Confirm Application Deletion
                </h2>
                <p className="text-sm text-gray-700">
                    Delete <b>{applicantName}</b>&apos;s {applicationLabel} application?
                </p>
                <p className="text-sm text-gray-600">
                    Deleting this application will permanently remove it from the system.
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
                        className="w-40 rounded bg-red-900 px-3 py-1.5 font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isSubmitting ? "Deleting..." : "Confirm Deletion"}
                    </button>
                </div>
            </section>
        </div>
    );
};
