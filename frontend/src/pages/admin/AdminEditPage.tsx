import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { NotificationCard } from "../../components/cards/NotificationCard.tsx";
import { ImageCropModal } from "../../components/ImageCrop.tsx";
import { Input } from "../../components/Input/Input.tsx";
import { useUpdate } from "../../hooks/useUpdate.ts";
import { getPasswordChangeStatus, getProfilePictureById, getSelf, updateUser, type User } from "../../services/users.ts";
import { ApiError } from "../../services/error.ts";
import { joinName, toMiddleInitials } from "../../utils/names.ts";
import { Navbar } from "../../components/Navbar.tsx";

export const AdminEditPage = () => {
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { changeUserPassword } = useUpdate();
    const location = useLocation();
    const [admin, setAdmin] = useState<Partial<User>>({ role: "admin" });
    const [firstName, setFirstName] = useState("");
    const [middleName, setMiddleName] = useState("");
    const [lastName, setLastName] = useState("");
    const [employeeId, setEmployeeId] = useState("");
    const [email, setEmail] = useState("");
    const [currentPassword, setCurrentPassword] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [profilePicture, setProfilePicture] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showNotification, setShowNotification] = useState(false);
    const [notificationMessage, setNotificationMessage] = useState({ title: "", message: "" });
    const [hiddenFields, setHiddenFields] = useState({ current: true, password: true, confirm: true });
    const [lockedUntil, setLockedUntil] = useState<string | null>(null);
    const [lockSeconds, setLockSeconds] = useState(0);
    const [notify, setNotify] = useState(!!location.state?.notify);

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        const loadAdmin = async () => {
            try {
                const response = await getSelf();
                const user = response.user as User;
                setAdmin(user);
                setFirstName(user.firstName);
                setMiddleName(user.middleName);
                setLastName(user.lastName);
                setEmployeeId(user.employeeId ?? "");
                setEmail(user.email);
                if (user.profilePictureUrl) {
                    const pictureResponse = await getProfilePictureById(user.id);
                    setPreviewUrl(pictureResponse.url as string);
                }
            } catch (loadError) {
                console.error("Error loading admin profile:", loadError);
                setError(loadError instanceof Error ? loadError.message : "Unable to load your profile.");
            }
        };
        loadAdmin();
    }, []);

    useEffect(() => () => {
        if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    }, [previewUrl]);

    useEffect(() => {
        getPasswordChangeStatus()
            .then((status) => setLockedUntil(status.lockedUntil))
            .catch((statusError) => console.error("Error loading password lock status:", statusError));
    }, []);

    useEffect(() => {
        if (!lockedUntil) {
            return;
        }
        const updateRemaining = () => {
            const remaining = Math.max(0, Math.ceil((new Date(lockedUntil).getTime() - Date.now()) / 1000));
            setLockSeconds(remaining);
            if (remaining === 0) {
                setLockedUntil(null);
                setError("");
            }
        };
        updateRemaining();
        const timer = window.setInterval(updateRemaining, 1000);
        return () => window.clearInterval(timer);
    }, [lockedUntil]);

    const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0] ?? null;
        event.target.value = "";
        if (file) setPendingFile(file);
    };

    const handleCropConfirm = (file: File) => {
        setProfilePicture(file);
        setPreviewUrl((previous) => {
            if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
            return URL.createObjectURL(file);
        });
        setPendingFile(null);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        const fullName = joinName({ firstName, middleName, lastName });

        if (fullName !== (admin.username ?? "")) {
            if (!firstName.trim()) {
                setError("First name is required.");
                return;
            }
            if (!lastName.trim()) {
                setError("Last name is required.");
                return;
            }
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError("Invalid email format.");
            return;
        }
        const normalizedEmployeeId = employeeId.trim().toUpperCase();
        if (normalizedEmployeeId && !/^ICPSMB-\d{4}-\d{4}$/.test(normalizedEmployeeId)) {
            setError("Employee ID must use the format ICPSMB-2025-0000.");
            return;
        }
        if (password && !currentPassword) {
            setError("Enter your old password before changing your password.");
            return;
        }
        if (password && password.length < 6) {
            setError("Password must be at least 6 characters long.");
            return;
        }
        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setIsSubmitting(true);
        try {
            if (password) {
                await changeUserPassword(currentPassword, password, setError);
            }

            const response = await updateUser(admin.id!, {
                username: fullName,
                firstName: firstName.trim(),
                middleName: middleName.trim() || "",
                lastName: lastName.trim(),
                employeeId: normalizedEmployeeId || null,
                email,
                profilePicture,
            });
            setAdmin(response.user);
            setMiddleName(toMiddleInitials(middleName));
            setPassword("");
            setConfirmPassword("");
            setCurrentPassword("");
            setNotificationMessage({ title: "Profile Updated", message: "Your admin profile was updated successfully." });
            setShowNotification(true);
        } catch (submitError) {
            console.error("Error updating admin profile:", submitError);
            if (submitError instanceof ApiError && submitError.status === 423) {
                const lock = submitError.details.lockedUntil ?? submitError.details.restrictedUntil;
                if (typeof lock === "string") setLockedUntil(lock);
            }
            setError(submitError instanceof Error ? submitError.message : "Unable to update your profile.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleField = (field: keyof typeof hiddenFields) => {
        setHiddenFields((fields) => ({ ...fields, [field]: !fields[field] }));
    };

    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="w-full max-w-4xl mx-auto flex-1 p-4 sm:p-8">
                <button onClick={() => navigate("/admin-profile")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin profile
                </button>
                <form className="flex flex-col gap-2" onSubmit={handleSubmit}>
                    {lockSeconds > 0 && <div className="text-red-700" role="alert">Password changes are locked. Try again in {Math.floor(lockSeconds / 60)}:{String(lockSeconds % 60).padStart(2, "0")}.</div>}
                    {error && lockSeconds === 0 && <div className="text-red-700 px-2" role="alert">{error}</div>}

                    <div>
                        <label className="block text-sm font-medium text-gray-700" htmlFor="profilePicture">Profile Picture:</label>
                        {previewUrl ? (
                            <div className="mt-2 flex items-center flex-col justify-center gap-3">
                                <img src={previewUrl} alt="Selected profile" className="w-35 h-35 rounded-md object-cover ring-1 ring-gray-200" />
                                <div className="flex gap-3 text-xs">
                                    <button type="button" onClick={() => fileInputRef.current?.click()} className="text-blue-800 hover:underline">Change</button>
                                </div>
                            </div>
                        ) : (
                                <input
                                    ref={fileInputRef}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3"
                                    id="profilePicture"
                                    type="file"
                                    name="profilePicture"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleFileSelected}
                                    required
                                />
                            )}

                            {previewUrl && (
                                <input
                                    ref={fileInputRef}
                                    className="hidden"
                                    type="file"
                                    name="profilePicture"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleFileSelected}
                                />
                            )}

                        <input ref={fileInputRef} className="hidden" type="file" id="profilePicture" accept="image/png,image/jpeg,image/webp" onChange={handleFileSelected} />
                    </div>

                    <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-3">
                        <Input label="First Name" id="adminFirstName" type="text" placeholder="First Name" name="firstName" value={firstName} onChange={(event) => setFirstName(event.target.value)} error={error?.includes("First name") ? error : undefined} />
                        <Input label="Middle Name (optional)" id="adminMiddleName" type="text" placeholder="Middle Name" name="middleName" value={middleName} onChange={(event) => setMiddleName(event.target.value)} isRequired={false} />
                        <Input label="Last Name" id="adminLastName" type="text" placeholder="Last Name" name="lastName" value={lastName} onChange={(event) => setLastName(event.target.value)} error={error?.includes("Last name") ? error : undefined} />
                    </div>
                    <div>
                        <p className="mb-2 text-xs text-gray-500">Saved as: {joinName({ firstName, middleName, lastName }) || "-"}</p>
                        <Input label="Employee ID" id="adminEmployeeId" type="text" placeholder="YYYY-NNNN-ICP" name="employeeId" value={employeeId} onChange={(event) => setEmployeeId(event.target.value.toUpperCase())} isRequired={true} error={error?.includes("Employee ID") ? error : undefined} />
                    </div>
                    <Input label="Email" id="adminEmail" type="email" placeholder="Email" name="email" value={email} onChange={(event) => setEmail(event.target.value)} error={error?.includes("email") ? error : undefined} />
                    <div className="relative">
                        <Input label="Old Password" id="currentPassword" type={hiddenFields.current ? "password" : "text"} placeholder="Old Password" name="currentPassword" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} isRequired={false} error={error?.includes("Current password") ? error : undefined} />
                        <button type="button" onClick={() => toggleField("current")} className="absolute right-3 top-9 text-gray-500 bg-none">{hiddenFields.current ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                    </div>
                    <div className="relative">
                        <Input label="New Password" id="newPassword" type={hiddenFields.password ? "password" : "text"} placeholder="New Password" name="password" value={password} onChange={(event) => setPassword(event.target.value)} isRequired={false} error={error?.includes("Passwords") || error?.includes("Password") ? error : undefined}/>
                        <button type="button" onClick={() => toggleField("password")} className="absolute right-3 top-9 text-gray-500 bg-none">{hiddenFields.password ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                    </div>
                    <div className="relative">
                        <Input label="Confirm New Password" id="confirmPassword" type={hiddenFields.confirm ? "password" : "text"} placeholder="Confirm New Password" name="confirmPassword" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} isRequired={false} error={error?.includes("Passwords") || error?.includes("Password") ? error : undefined}/>
                        <button type="button" onClick={() => toggleField("confirm")} className="absolute right-3 top-9 text-gray-500 bg-none">{hiddenFields.confirm ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                    </div>
                    <p className="text-sm text-gray-500">Forgot your password? <button type="button" onClick={() => navigate("/forgot-password", { state: { isAdmin: true, fromProfile: true, email } })} className="text-blue-600 hover:underline">Click here</button></p>

                    <div className="flex justify-end gap-3">
                        <button type="button" onClick={() => navigate("/admin-profile")} className="border border-gray-300 bg-white text-gray-700 font-semibold py-2 px-4 rounded">Cancel</button>
                        <button type="submit" disabled={isSubmitting || !admin.id || lockSeconds > 0} className="bg-blue-800 hover:bg-blue-900 disabled:bg-gray-400 text-white font-bold py-2 px-4 rounded">{isSubmitting ? "Saving..." : "Save Changes"}</button>
                    </div>
                </form>
            </main>
            {showNotification && <NotificationCard title={notificationMessage.title} message={notificationMessage.message} onClose={() => setShowNotification(false)} />}
            {notify && <NotificationCard title="Success" message="Password changed successfully!" onClose={() => setNotify(false)} />}
            {pendingFile && <ImageCropModal file={pendingFile} onConfirm={handleCropConfirm} onClose={() => setPendingFile(null)} />}
        </div>
    );
};