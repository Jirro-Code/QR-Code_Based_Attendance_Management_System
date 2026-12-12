import { useUpdate } from "../../../hooks/useUpdate.ts";
import { useScrollFunctions } from "../../../hooks/useScrollFunctions.ts";
import { useView } from "../../../hooks/useView.ts";
import { useEffect, useRef, useState } from "react";
import { Input }  from "../../Input/Input.tsx";
import { type User } from "../../../services/users.ts";
import { SelectionField } from "../../Input/SelectionField.tsx";
import { CancelButton } from "../../Button.tsx";
import { ImageCropModal } from "../../../components/ImageCrop.tsx";
import { ArrowLeftRight, Eye, EyeOff } from "lucide-react";
import { getSectionsForStrand, isValidStrandSection } from "../../../utils/studentSections";
import { joinName, toMiddleInitials } from "../../../utils/names";

type UpdateUserCardProps = {
    student: Partial<User>;
    onUpdated: (updatedUser: User) => void;
    setShowNotification: React.Dispatch<React.SetStateAction<boolean>>;
    onSetNotif: React.Dispatch<React.SetStateAction<{ title: string; message: string}>>;
    onClose: () => void;
};

export const UpdateUserCard = ({ student, onUpdated, setShowNotification, onSetNotif, onClose }: UpdateUserCardProps) => {
    const { useUpdateUser } = useUpdate();
    const { useViewProfilePicture } = useView();
    const { useScrollToTopOverflow } = useScrollFunctions();
    const [formData, setFormData] = useState<Partial<User>>(() => ({ ...student }));
    const [firstName, setFirstName] = useState(student.firstName ?? "");
    const [middleName, setMiddleName] = useState(student.middleName ?? "");
    const [lastName, setLastName] = useState(student.lastName ?? "");
    const [confirmPassword, setConfirmPassword] = useState<string>("");
    const [error, setError] = useState<string>("");
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const updateCardRef = useRef<HTMLDivElement>(null);
    const hasContent = Object.values(formData).some((value) => String(value ?? "").trim() !== "") || confirmPassword.trim() !== "";
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isHidden, setIsHidden] = useState(true);
    const [isHidden2, setIsHidden2] = useState(true);

    const fieldError = (...labels: string[]) =>
        labels.some((label) => error.toLowerCase().includes(label.toLowerCase())) ? error : undefined;

    useEffect(() => {
        let isMounted = true;

        const loadProfilePicture = async () => {
            if (!student.id || !student.profilePictureUrl) {
                setPreviewUrl(null);
                return;
            }

            try {
                const pictureUrl = await useViewProfilePicture(student.id, () => {});
                if (isMounted) {
                    setPreviewUrl(pictureUrl);
                }
            }
            catch (pictureError) {
                console.error("Error loading profile picture:", pictureError);
            }
        };

        loadProfilePicture();

        return () => {
            isMounted = false;
        };
    }, [student.id, student.profilePictureUrl]);

    const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name } = e.target;
        let value = e.target.value;
        setError("");

        if (name === "confirmPassword") {
            setConfirmPassword(value);
            return;
        }

        if (name === "studentLRN") value = value.replace(/\D/g, "").slice(0, 12);
        else if (name === "studentId") value = value.replace(/\s/g, "").toUpperCase();
        else if (name === "email" || name === "studentSection") value = value.replace(/\s/g, "");

        setFormData((current) => ({
            ...current,
            [name]: value,
            ...(name === "studentStrand" ? { studentSection: "" } : {}),
        }));
    };

    const handleNameChange = (setter: React.Dispatch<React.SetStateAction<string>>) =>
        (e: React.ChangeEvent<HTMLInputElement>) => {
            setError("");
            setter(e.target.value);
        };

    const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        e.target.value = "";
        if (file) {
            setPendingFile(file);
        }
    };

    const handleCropConfirm = (croppedFile: File) => {
        setFormData((current) => ({ ...current, profilePicture: croppedFile }));
        setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(croppedFile);
        });
        setPendingFile(null);
    };

    const handleUpdate = async (data: Partial<User>) => {
        setIsSubmitting(true);

        try {
            const cleanFirst = firstName.trim();
            const cleanMiddle = middleName.trim();
            const cleanLast = lastName.trim();
            const fullName = joinName({ firstName: cleanFirst, middleName: cleanMiddle, lastName: cleanLast });

            if (fullName !== (student.username ?? "")) {
                if (!cleanFirst) {
                    useScrollToTopOverflow(updateCardRef);
                    setError("First name is required.");
                    return;
                }

                if (!cleanLast) {
                    useScrollToTopOverflow(updateCardRef);
                    setError("Last name is required.");
                    return;
                }
            }
            if (fullName.length < 2) {
                useScrollToTopOverflow(updateCardRef);
                setError("Student name must be at least 2 characters long.");
                return;
            }

            const email = data.email?.trim();
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                useScrollToTopOverflow(updateCardRef);
                setError("Invalid email format.");
                return;
            }

            if (confirmPassword && !data.password) {
                useScrollToTopOverflow(updateCardRef);
                setError("Ensure that the password is filled out.");
                return;
            }

            if (data.password) {
                if (data.password.length < 6) {
                    useScrollToTopOverflow(updateCardRef);
                    setError("Password must be at least 6 characters long.");
                    return;
                }
                if (data.password !== confirmPassword) {
                    useScrollToTopOverflow(updateCardRef);
                    setError("Passwords do not match!");
                    return;
                }
            }

            if (data.studentId && !/^\d{4}-\d{4}-ICP$/.test(data.studentId)) {
                useScrollToTopOverflow(updateCardRef);
                setError("Invalid Student ID format. Use 2025-0000-ICP.");
                return;
            }

            if (data.studentLRN && !/^\d{12}$/.test(String(data.studentLRN))) {
                useScrollToTopOverflow(updateCardRef);
                setError("Student LRN must be exactly 12 digits long.");
                return;
            }

            const studentSection = data.studentSection?.replace(/\s+/g, "").trim();
            const studentStrand = data.studentStrand ?? student.studentStrand;
            if (studentStrand && studentSection && !isValidStrandSection(studentStrand, studentSection)) {
                useScrollToTopOverflow(updateCardRef);
                setError("Choose a section that belongs to the selected strand.");
                return;
            }

            setError("");
            const filteredData = Object.fromEntries(
                Object.entries(data).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "")
            ) as Partial<User>;
            if (studentSection) {
                filteredData.studentSection = studentSection;
            }
            if (email) {
                filteredData.email = email;
            }
            filteredData.username = fullName;
            filteredData.firstName = cleanFirst;
            filteredData.middleName = cleanMiddle;
            filteredData.lastName = cleanLast;

            const updatedUser = await useUpdateUser({ ...filteredData, id: student.id! } as User, setError);

            onUpdated(updatedUser);
            setConfirmPassword("");
            setMiddleName((current) => toMiddleInitials(current));
            onSetNotif({
                title: "Update Successful",
                message: "Data updated successfully!"
            });
            setShowNotification(true);
        }
        catch (error) {
            useScrollToTopOverflow(updateCardRef);
            console.error("Error updating data:", error);
            onSetNotif({ title: "Update Failed",message: "Failed to update data." });
        }
        finally {
            setIsSubmitting(false);
        }
    };

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!hasContent || isSubmitting) return;
        handleUpdate(formData);
    }

    const color = student.isArchived ? "gray-500" : "blue-900";

    return (
        <div onClick={onClose} className="fixed inset-0 bg-black/40 flex flex-col items-center justify-center z-50 p-4">
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-250 h-160 sm:h-140 lg:h-125 max-h-[90vh] flex flex-col rounded-lg shadow-lg overflow-hidden">

                <div className={`bg-${color} px-4 py-5 sm:px-6 flex items-center justify-between gap-3 shrink-0`}>
                    <h1 className="text-white text-xl font-bold wrap-break-words truncate">{student.username}</h1>
                    <CancelButton onClose={onClose} color="white"/>
                </div>

                <div ref={updateCardRef} id="update-user-card" className="scrollable-card bg-white px-4 py-4 sm:px-6 sm:py-5 flex-1 overflow-y-auto overscroll-contain">
                    {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

                    <form id="updateForm" onSubmit={handleSubmit} className="flex flex-col gap-3">
                        <div className="flex flex-col mb-2 sm:col-span-2 lg:col-span-1">
                            <label className="block text-sm font-medium text-gray-700" htmlFor="profilePicture">
                                Profile Picture:
                            </label>

                            {previewUrl ? (
                                <div className="mt-2 flex flex-col items-center gap-1">
                                    <img src={previewUrl} alt="Selected profile" className="w-30 h-30 rounded-md object-cover ring-1 ring-gray-200 shrink-0" />
                                    <div className="flex flex-col items-center gap-1 min-w-0">
                                        <span className="text-sm text-gray-700 truncate">{formData.profilePicture?.name}</span>
                                        <div className="flex">
                                            <label htmlFor="profilePicture" className="text-xs flex gap-1 items-center text-blue-800 hover:underline cursor-pointer">
                                                <ArrowLeftRight size={12} /> Change
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <input className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 text-sm" id="profilePicture" type="file" name="profilePicture" accept="image/png,image/jpeg,image/webp" onChange={handleFileSelected}/>
                            )}

                            {previewUrl && ( <input className="hidden" id="profilePicture" type="file" name="profilePicture" accept="image/png,image/jpeg,image/webp" onChange={handleFileSelected} />)}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">

                            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:col-span-2 sm:grid-cols-3 lg:col-span-3">
                                <Input label="First Name" id="studentFirstName" type="text" placeholder="First Name" onChange={handleNameChange(setFirstName)} name="firstName" value={firstName || ""} isRequired={false} error={fieldError("first name", "student name")} />
                                <Input label="Middle Name (optional)" id="studentMiddleName" type="text" placeholder="Middle Name" onChange={handleNameChange(setMiddleName)} name="middleName" value={middleName || ""} isRequired={false} />
                                <Input label="Last Name" id="studentLastName" type="text" placeholder="Last Name" onChange={handleNameChange(setLastName)} name="lastName" value={lastName || ""} isRequired={false} error={fieldError("last name")} />
                                <p className="text-xs text-gray-500 sm:col-span-3">Saved as: {joinName({ firstName, middleName, lastName }) || "-"}</p>
                            </div>
                            <Input label="Email" id="studentEmail" type="email" placeholder="example09@gmail.com" onChange={handleFormChange} name="email" value={formData.email ?? ""} isRequired={false} error={fieldError("email")} />
                            <Input label="Student LRN" id="studentLRN" type="number" placeholder="XXXXXXXXXXXX" onChange={handleFormChange} name="studentLRN" value={formData.studentLRN ?? ""} isRequired={false} error={fieldError("lrn")} />
                            <Input label="Student ID" id="studentID" type="text" placeholder="2025-0000-ICP" onChange={handleFormChange} name="studentId" value={formData.studentId ?? ""} isRequired={false} error={fieldError("student id")} />
                            <SelectionField label="Student Strand" id="studentStrand" value={formData.studentStrand ?? ""} onChange={handleFormChange} isRequired={false}
                                placeholder="Select strand"
                                options={[
                                    "ICT",
                                    "HRCTO",
                                    "GAS",
                                    "HUMSS",
                                    "ABM",
                                    "STEM",
                                    "AAD"
                                ]}
                            />
                            <SelectionField label="Section" id="studentSection" value={formData.studentSection ?? ""} onChange={handleFormChange} isRequired={false}
                                disabled={!formData.studentStrand}
                                placeholder={formData.studentStrand ? "Select a section" : "Select a strand first"}
                                options={getSectionsForStrand(formData.studentStrand ?? "")}
                            />
                            <div className="relative">
                                <Input label="Password" id="studentPassword" type={isHidden ? "password" : "text" } placeholder="Password" onChange={handleFormChange} name="password" value={formData.password ?? ""} isRequired={false} error={fieldError("password")} />
                                <button type="button" aria-label={isHidden ? "Show password" : "Hide password"} onClick={() => setIsHidden(!isHidden)} className="absolute right-3 top-9 text-gray-500 hover:text-gray-600 focus:outline-none bg-none">
                                    {isHidden ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                            <div className="relative">
                                <Input label="Confirm Password" id="confirmPassword" type={isHidden2 ? "password" : "text" } placeholder="Confirm Password" onChange={handleFormChange} name="confirmPassword" value={confirmPassword} isRequired={false} error={fieldError("do not match", "filled out")} />
                                <button type="button" aria-label={isHidden2 ? "Show confirmation password" : "Hide confirmation password"} onClick={() => setIsHidden2(!isHidden2)} className="absolute right-3 top-9 text-gray-500 hover:text-gray-600 focus:outline-none bg-none">
                                    {isHidden2 ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>

                <div className="bg-white border-t border-gray-200 px-4 py-3 sm:px-6 sm:py-4 shrink-0 flex flex-row justify-between items-center gap-2 sm:gap-3">
                    <button type="button" onClick={onClose} className="bg-gray-100 border border-gray-400 hover:bg-gray-200 text-gray-500 font-bold py-1.5 px-4 rounded">
                        Cancel
                    </button>
                    <button type="submit" form="updateForm" className={`w-35 text-white py-1.5 px-4 rounded ${hasContent ? "bg-blue-800 hover:bg-blue-900" : "bg-gray-500"}`} disabled={!hasContent || isSubmitting}>
                        {isSubmitting ? "Saving..." : "Save Changes"}
                    </button>
                </div>
            </div>
            {pendingFile && <ImageCropModal file={pendingFile} onConfirm={handleCropConfirm} onClose={() => setPendingFile(null)}/>}
        </div>
    );
}