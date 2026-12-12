import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Eye, EyeOff } from "lucide-react";
import icp from "../assets/icp.png";
import { ApiError } from "../services/error";
import {
    checkRegisteredAccountDuplicates,
    getApplicationSubmissionLimit,
    submitApplication,
    type ApplicationSubmissionLimit,
} from "../services/applications";
import { Input } from "../components/Input/Input";
import { SelectionField } from "../components/Input/SelectionField";
import { ImageCropModal } from "../components/ImageCrop";
import { NotificationCard } from "../components/cards/NotificationCard";
import { getSectionsForStrand, isValidStrandSection } from "../utils/studentSections";
import { joinName } from "../utils/names";

type RegistrationKind = "student" | "admin";

type RegistrationForm = {
    firstName: string;
    middleName: string;
    lastName: string;
    email: string;
    studentLRN: string;
    studentId: string;
    employeeId: string;
    studentStrand: string;
    studentSection: string;
    password: string;
    confirmPassword: string;
    profilePicture: File | null;
    idPicture: File | null;
};

type RegistrationTextField = Exclude<keyof RegistrationForm, "profilePicture" | "idPicture">;

const emptyForm = (): RegistrationForm => ({
    email: "",
    firstName: "",
    middleName: "",
    lastName: "",
    studentLRN: "",
    studentId: "",
    employeeId: "",
    studentStrand: "",
    studentSection: "",
    password: "",
    confirmPassword: "",
    profilePicture: null,
    idPicture: null,
});

const RegistrationFormPage = ({ kind }: { kind: RegistrationKind }) => {
    const isStudent = kind === "student";
    const [form, setForm] = useState(emptyForm);
    const [previewUrls, setPreviewUrls] = useState<{ profilePicture: string | null; idPicture: string | null }>({
        profilePicture: null,
        idPicture: null,
    });
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submissionLimit, setSubmissionLimit] = useState<ApplicationSubmissionLimit | null>(null);
    const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
    const profilePictureInput = useRef<HTMLInputElement>(null);
    const idPictureInput = useRef<HTMLInputElement>(null);
    const submissionInProgress = useRef(false);
    const [pendingProfilePicture, setPendingProfilePicture] = useState<File | null>(null);
    const [hiddenPasswords, setHiddenPasswords] = useState({ password: true, confirmPassword: true });

    useEffect(() => () => {
        if (previewUrls.profilePicture) URL.revokeObjectURL(previewUrls.profilePicture);
    }, [previewUrls.profilePicture]);

    useEffect(() => () => {
        if (previewUrls.idPicture) URL.revokeObjectURL(previewUrls.idPicture);
    }, [previewUrls.idPicture]);

    const updateForm = (field: keyof RegistrationForm, value: string | File | null) => {
        setForm((current) => ({ ...current, [field]: value }));
        setIdempotencyKey(null);
        if (field === "profilePicture" || field === "idPicture") {
            setPreviewUrls((current) => ({
                ...current,
                [field]: value instanceof File ? URL.createObjectURL(value) : null,
            }));
        }
        setError("");
        setSuccess("");
    };

    const handleTextChange = (field: RegistrationTextField) =>
        (event: React.ChangeEvent<HTMLInputElement>) => updateForm(field, event.target.value);

    const validateImageFile = (file: File, label: string) => {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            return `${label} must be a JPEG, PNG, or WebP image.`;
        }
        if (file.size > 5 * 1024 * 1024) {
            return `${label} must be 5 MB or smaller.`;
        }
        return "";
    };

    const handleProfilePictureSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        const imageError = validateImageFile(file, "2x2 profile picture");
        if (imageError) {
            setError(imageError);
            return;
        }
        setPendingProfilePicture(file);
    };

    const handleIdPictureSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0] ?? null;
        const imageError = file ? validateImageFile(file, `${isStudent ? "Student" : "Admin"} ID picture`) : "";
        if (imageError) {
            setError(imageError);
            event.currentTarget.value = "";
            return;
        }
        updateForm("idPicture", file);
    };

    const handleProfilePictureCrop = (file: File) => {
        updateForm("profilePicture", file);
        setPendingProfilePicture(null);
    };

    const fieldError = (...labels: string[]) =>
        labels.some((label) => error.toLowerCase().includes(label.toLowerCase())) ? error : undefined;

    const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submissionInProgress.current) return;
        setError("");
        setSuccess("");

        const firstName = form.firstName.trim();
        const middleName = form.middleName.trim();
        const lastName = form.lastName.trim();

        if (!firstName) {
            setError("First name is required.");
            return;
        }
        if (!lastName) {
            setError("Last name is required.");
            return;
        }
        
        const fullName = joinName({ firstName, middleName, lastName });

        if (form.password.length < 6) {
            setError("Password must be at least 6 characters long.");
            return;
        }
        if (form.password !== form.confirmPassword) {
            setError("Passwords do not match.");
            return;
        }
        const profilePicture = form.profilePicture;
        const idPicture = form.idPicture;
        if (!profilePicture) {
            setError("Please upload your 2x2 profile picture.");
            return;
        }
        if (!idPicture) {
            setError(`Please upload your ${isStudent ? "student" : "admin"} ID picture.`);
            return;
        }
        const imageFiles = [
            { file: profilePicture, label: "2x2 profile picture" },
            { file: idPicture, label: `${isStudent ? "student" : "admin"} ID picture` },
        ];
        for (const { file, label } of imageFiles) {
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                setError(`${label} must be a JPEG, PNG, or WebP image.`);
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                setError(`${label} must be 5 MB or smaller.`);
                return;
            }
        }
        if (!isStudent && !/^ICPSMB-\d{4}-\d{4}$/.test(form.employeeId)) {
            setError("Employee ID must use the format ICPSMB-2025-0000.");
            return;
        }
        if (isStudent && !/^\d{4}-\d{4}-ICP$/.test(form.studentId)) {
            setError("Student ID must use the format 2025-0000-ICP.");
            return;
        }
        if (isStudent && !/^\d{12}$/.test(form.studentLRN)) {
            setError("LRN must be exactly 12 digits.");
            return;
        }
        if (isStudent && !isValidStrandSection(form.studentStrand, form.studentSection)) {
            setError("Choose a section that belongs to the selected strand.");
            return;
        }

        const data = new FormData();
        data.append("username", fullName);
        data.append("firstName", firstName);
        data.append("middleName", middleName);
        data.append("lastName", lastName);
        data.append("email", form.email.trim());
        data.append("password", form.password);
        data.append("confirmPassword", form.confirmPassword);
        data.append("profilePicture", profilePicture);
        data.append("idPicture", idPicture);
        if (isStudent) {
            data.append("studentLRN", form.studentLRN);
            data.append("studentId", form.studentId.trim());
            data.append("studentStrand", form.studentStrand);
            data.append("studentSection", form.studentSection.trim());
        } else {
            data.append("employeeId", form.employeeId.trim());
        }

        submissionInProgress.current = true;
        setIsSubmitting(true);
        try {
            const limit = await getApplicationSubmissionLimit();
            setSubmissionLimit(limit);
            if (limit.remaining === 0) {
                setError(limit.message ?? "This device has reached its daily application limit.");
                return;
            }

            const duplicateCheck = await checkRegisteredAccountDuplicates(kind, {
                email: form.email.trim(),
                ...(isStudent
                    ? { studentId: form.studentId.trim(), studentLRN: form.studentLRN }
                    : { employeeId: form.employeeId.trim() }),
            });
            if (duplicateCheck.duplicateFields.length) {
                setError(`A registered account already uses: ${duplicateCheck.duplicateFields.join(", ")}.`);
                return;
            }
            const requestKey = idempotencyKey ?? crypto.randomUUID();
            setIdempotencyKey(requestKey);
            const response = await submitApplication(kind, data, requestKey);
            const result = await response.json() as { message: string };
            setIdempotencyKey(null);
            setSuccess(result.message);
            setForm(emptyForm());
            setPreviewUrls({ profilePicture: null, idPicture: null });
            if (profilePictureInput.current) profilePictureInput.current.value = "";
            if (idPictureInput.current) idPictureInput.current.value = "";
            try {
                setSubmissionLimit(await getApplicationSubmissionLimit());
            } catch (limitError) {
                console.error("Unable to refresh the application submission limit:", limitError);
                setError("Your application was submitted, but the daily limit status could not be refreshed. It will be checked before your next submission.");
            }
        } catch (requestError) {
            if (requestError instanceof ApiError) {
                const duplicateFields = requestError.details.duplicateFields;
                if (Array.isArray(duplicateFields) && duplicateFields.length > 0
                    && duplicateFields.every((field): field is string => typeof field === "string")) {
                    setError(`Duplicate value detected for: ${duplicateFields.join(", ")}.`);
                } else {
                    setError(requestError.message);
                }
            } else {
                setError("Unable to submit your application. Please try again.");
            }
        } finally {
            submissionInProgress.current = false;
            setIsSubmitting(false);
        }
    };

    const title = isStudent ? "Student registration" : "Admin registration";

    return (
        <main className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-950 sm:py-12">
            <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <header className="flex items-center justify-start border-b border-zinc-200 px-5 py-4 sm:px-8">

                    <div className="flex items-center gap-2">
                        <img src={icp} alt="" className="h-8 w-8 object-contain" />
                        <span className="font-bold tracking-tight">AttendScan</span>
                    </div>
                </header>

                <div className="px-5 py-7 sm:px-8 sm:py-9">
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
                    <p className="mt-2 text-sm leading-6 text-zinc-600">
                        Submit your information for administrator review. Your account will not be active until your application is approved.
                    </p>

                    {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

                    <form onSubmit={onSubmit} className="mt-6 space-y-5">
                        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                            <div className="grid grid-cols-1 gap-x-4 sm:col-span-2 sm:grid-cols-3">
                                <Input
                                    label="First name"
                                    id="firstName"
                                    type="text"
                                    placeholder="First name"
                                    name="firstName"
                                    value={form.firstName}
                                    onChange={handleTextChange("firstName")}
                                    error={fieldError("first name")}
                                />
                                <Input
                                    label="Middle name (optional)"
                                    id="middleName"
                                    type="text"
                                    placeholder="Middle name"
                                    name="middleName"
                                    value={form.middleName}
                                    onChange={handleTextChange("middleName")}
                                    error={fieldError("middle name")}
                                />
                                <Input
                                    label="Last name"
                                    id="lastName"
                                    type="text"
                                    placeholder="Last name"
                                    name="lastName"
                                    value={form.lastName}
                                    onChange={handleTextChange("lastName")}
                                    error={fieldError("last name")}
                                />
                                <p className="text-xs text-zinc-500 sm:col-span-3">Saved as: {joinName(form) || "-"}</p>
                            </div>

                            {isStudent ? (
                                <>
                                    <Input
                                        label="Email address"
                                        id="email"
                                        type="email"
                                        placeholder="example@email.com"
                                        name="email"
                                        value={form.email}
                                        onChange={handleTextChange("email")}
                                        error={fieldError("email")}
                                    />
                                    <Input
                                        label="Learner Reference Number (LRN)"
                                        id="studentLRN"
                                        type="number"
                                        placeholder="12-digit LRN"
                                        name="studentLRN"
                                        value={form.studentLRN}
                                        onChange={handleTextChange("studentLRN")}
                                        error={fieldError("LRN")}
                                    />
                                    <Input
                                        label="Student ID"
                                        id="studentId"
                                        type="text"
                                        placeholder="2025-0000-ICP"
                                        name="studentId"
                                        value={form.studentId}
                                        onChange={handleTextChange("studentId")}
                                        error={fieldError("student ID")}
                                    />
                                    <SelectionField
                                        label="Strand"
                                        id="studentStrand"
                                        value={form.studentStrand}
                                        onChange={(event) => {
                                            setForm((current) => ({ ...current, studentStrand: event.target.value, studentSection: "" }));
                                            setError("");
                                        }}
                                        placeholder="Select a strand"
                                        options={["ICT", "HRCTO", "GAS", "HUMSS", "ABM", "STEM", "AAD"]}
                                    />
                                    <SelectionField
                                        label="Section"
                                        id="studentSection"
                                        placeholder={form.studentStrand ? "Select a section" : "Select a strand first"}
                                        value={form.studentSection}
                                        onChange={(event) => updateForm("studentSection", event.target.value)}
                                        options={getSectionsForStrand(form.studentStrand)}
                                        disabled={!form.studentStrand}
                                    />
                                </>
                            ) : (
                                <>
                                    <Input
                                        label="Employee ID"
                                        id="employeeId"
                                        type="text"
                                        placeholder="Employee Number"
                                        name="employeeId"
                                        value={form.employeeId}
                                        onChange={handleTextChange("employeeId")}
                                        error={fieldError("employee", "employee ID")}
                                    />
                                    <div className="sm:col-span-2">

                                        <Input
                                            label="Email address"
                                            id="email"
                                            type="email"
                                            placeholder="example@email.com"
                                            name="email"
                                            value={form.email}
                                            onChange={handleTextChange("email")}
                                            error={fieldError("email")}
                                        />
                                    </div>
                                </>
                            )}

                            <div className="relative">
                                <Input
                                    label="Password"
                                    id="password"
                                    type={hiddenPasswords.password ? "password" : "text"}
                                    placeholder="Password"
                                    name="password"
                                    value={form.password}
                                    onChange={handleTextChange("password")}
                                    error={fieldError("password")}
                                />
                                <button
                                    type="button"
                                    aria-label={hiddenPasswords.password ? "Show password" : "Hide password"}
                                    onClick={() => setHiddenPasswords((current) => ({ ...current, password: !current.password }))}
                                    className="absolute right-3 top-9 text-gray-500 hover:text-gray-700"
                                >
                                    {hiddenPasswords.password ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                            <div className="relative">
                                <Input
                                    label="Confirm password"
                                    id="confirmPassword"
                                    type={hiddenPasswords.confirmPassword ? "password" : "text"}
                                    placeholder="Confirm password"
                                    name="confirmPassword"
                                    value={form.confirmPassword}
                                    onChange={handleTextChange("confirmPassword")}
                                    error={fieldError("password")}
                                />
                                <button
                                    type="button"
                                    aria-label={hiddenPasswords.confirmPassword ? "Show confirmation password" : "Hide confirmation password"}
                                    onClick={() => setHiddenPasswords((current) => ({ ...current, confirmPassword: !current.confirmPassword }))}
                                    className="absolute right-3 top-9 text-gray-500 hover:text-gray-700"
                                >
                                    {hiddenPasswords.confirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label className="block text-sm font-medium text-gray-700" htmlFor="profilePicture">Profile picture (2x2):</label>

                                {previewUrls.profilePicture ? (
                                    <div className="mt-1 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
                                        <div className="mt-2 flex flex-col items-center gap-1">
                                            <img src={previewUrls.profilePicture} alt="Selected profile" className="w-30 h-30 rounded-md object-cover ring-1 ring-gray-200 shrink-0" />
                                            <div className="flex flex-col items-center gap-1 min-w-0">
                                                <div className="flex">
                                                    <label htmlFor="profilePicture" className="text-xs flex gap-1 items-center text-blue-800 hover:underline cursor-pointer">
                                                        <ArrowLeftRight size={12} /> Change
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <input
                                        ref={profilePictureInput}
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 text-sm"
                                        id="profilePicture"
                                        name="profilePicture"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        aria-required="true"
                                        onChange={handleProfilePictureSelected}
                                    />
                                )}
                                {previewUrls.profilePicture && (<input className="hidden" id="profilePicture" type="file" name="profilePicture" accept="image/png,image/jpeg,image/webp" onChange={handleProfilePictureSelected} />)}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700" htmlFor="idPicture">{isStudent ? "Student" : "Admin"} ID picture:</label>

                                {previewUrls.idPicture ? (
                                    <div className="mt-1 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
                                        <div className="mt-2 flex flex-col items-center gap-1">
                                            <img src={previewUrls.idPicture} alt="ID picture preview" className=" max-h-40 max-w-full rounded-md border border-gray-200 object-contain" />
                                            <div className="flex flex-col items-center gap-1 min-w-0">
                                                <div className="flex">
                                                    <label htmlFor="idPicture" className="text-xs flex gap-1 items-center text-blue-800 hover:underline cursor-pointer">
                                                        <ArrowLeftRight size={12} /> Change
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <input
                                        ref={idPictureInput}
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 text-sm"
                                        id="idPicture"
                                        name="idPicture"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        aria-required="true"
                                        onChange={handleIdPictureSelected}
                                    />
                                )}
                                {previewUrls.idPicture && (<input className="hidden" id="idPicture" type="file" name="idPicture" accept="image/png,image/jpeg,image/webp" onChange={handleIdPictureSelected} />)}
                            </div>
                        </div>

                        <div className="flex w-full justify-start sm:justify-end">

                            <button
                                type="submit"
                                disabled={isSubmitting || submissionLimit?.remaining === 0}
                                className="w-full rounded-lg bg-blue-900 px-4 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-gray-400 sm:w-auto"
                            >
                                {isSubmitting ? "Submitting..." : "Submit application"}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
            {success && <NotificationCard title="Application submitted" message={success} onClose={() => setSuccess("")} />}
            {pendingProfilePicture && (
                <ImageCropModal
                    file={pendingProfilePicture}
                    onConfirm={handleProfilePictureCrop}
                    onClose={() => setPendingProfilePicture(null)}
                />
            )}
        </main>
    );
};

export const StudentRegistrationPage = () => <RegistrationFormPage kind="student" />;
export const AdminRegistrationPage = () => <RegistrationFormPage kind="admin" />;