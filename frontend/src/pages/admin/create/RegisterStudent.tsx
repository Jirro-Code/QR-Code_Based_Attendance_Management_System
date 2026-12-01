import { useEffect, useRef, useState } from "react";
import { Header } from "../../../components/Header.tsx";
import { Input } from "../../../components/Input/Input.tsx";
import { SelectionField } from "../../../components/Input/SelectionField.tsx";
import { type StudentRegisterPayload } from "../../../services/auth.ts";
import { useCreate } from "../../../hooks/useCreate.ts";
import { NotificationCard } from "../../../components/cards/NotificationCard.tsx";
import { ImageCropModal } from "../../../components/ImageCrop.tsx";
import { X, Eye, EyeOff } from "lucide-react";

export const RegisterStudent = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);
    const {useRegister} = useCreate();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isHidden, setIsHidden] = useState(true);
    const [isHidden2, setIsHidden2] = useState(true);
    const [showNotification, setShowNotification] = useState(false);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [notificationMessage, setNotificationMessage] = useState<{ title: string; message: string}>({
        title: "",
        message: ""
    });
    const [studentData, setStudentData] = useState<StudentRegisterPayload>({
        role: "user",
        profilePicture: null,
        username: "",
        email: "",
        password: "",
        studentId: "",
        studentLRN: "",
        studentStrand: "",
        studentSection: ""
    });
    
    
    const fileInputRef = useRef<HTMLInputElement>(null);
    
    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = e.target.name === "studentSection" ? e.target.value.replace(/\s+/g, "") : e.target.value;
        setConfirmPassword(e.target.name === "confirmPassword" ? value : confirmPassword);
        setStudentData((current) => ({...current, [e.target.name]: value}));
        if (e.target.name === "studentSection" && error.includes("Section")) {
            setError("");
        }
    }
    
    const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        e.target.value = "";
        if (file) {
            setPendingFile(file);
        }
    };
    
    const handleCropConfirm = (croppedFile: File) => {
        setStudentData((current) => ({ ...current, profilePicture: croppedFile }));
        setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(croppedFile);
        });
        setPendingFile(null);
    };
    
    const handleRemovePicture = () => {
        setStudentData((current) => ({ ...current, profilePicture: null }));
        setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return null;
        });
    };
    
    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        console.log("Submit Clicked");
        setIsSubmitting(true);
        try {
            if(studentData.username.trim().length < 2) {
                setError("Student name must be at least 2 characters long!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            if (!studentData.email.includes("@") || !studentData.email.includes(".")) {
                setError("Invalid email format!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            if (studentData.password.length < 6) {
                setError("Password must be at least 6 characters long!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            if (studentData.password !== confirmPassword) {
                setError("Passwords do not match!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            if (/^\d{4}-\d{4}-ICP$/.test(studentData.studentId) === false) {
                setError("Invalid Student ID format!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            if (studentData.studentLRN.length !== 12) {
                setError("Student LRN must be exactly 12 digits long!");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            const studentSection = studentData.studentSection.replace(/\s+/g, "").trim();
            if (!/^12-\d+$/.test(studentSection)) {
                setError("Section must follow the format 12-# (for example, 12-12).");
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                return;
            }
            await useRegister({ form: { ...studentData, studentSection }, setError, setShowNotification, setNotificationMessage});
            setStudentData({
                role: "user",
                profilePicture: null,
                username: "",
                email: "",
                password: "",
                studentId: "",
                studentLRN: "",
                studentStrand: "",
                studentSection: ""
            });
            setConfirmPassword("");
            setError("");
            setPreviewUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
            });
        }
        catch (error) {
            window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
            console.error("Error registering student:", error);
            setError(error instanceof Error ? error.message : "An unexpected error occurred.");
        
        }
        finally {
            setIsSubmitting(false);
        }
    };
    
    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            <Header title="Register Student" path="/admin-dashboard" />
            
            <div className="w-full max-w-5xl mx-auto flex-1 flex flex-col pt-6 sm:pt-10 p-4 sm:p-6">
                <form className="relative mt-3 flex-1 flex flex-col gap-3 sm:gap-6" onSubmit={handleSubmit}>
                    
                    <div className="min-h-0 flex-1 flex flex-col gap-3 sm:gap-6 pb-16 sm:pb-24">
                        {error && (
                            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
                                <strong className="font-bold">Error: </strong>
                                <span className="block sm:inline">{error}</span>
                            </div>
                        )}
                        
                        <div className="flex flex-col">
                            <label className="block text-sm font-medium text-gray-700" htmlFor="profilePicture">
                                Profile Picture:
                            </label>
                            
                            {previewUrl ? (
                                <div className="mt-2 flex items-center gap-3 justify-center flex-col">
                                    <img src={previewUrl} alt="Selected profile" className="w-30 h-30 rounded-md object-cover ring-1 ring-gray-200" />
                                    <div className="flex flex-col gap-1">
                                        <div className="flex gap-3">
                                            <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs text-blue-800 hover:underline cursor-pointer">
                                                Change
                                            </button>
                                            <button type="button" onClick={handleRemovePicture} className="text-xs text-red-600 hover:underline flex items-center gap-0.5">
                                                <X size={12} /> Remove
                                            </button>
                                        </div>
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
                        </div>
                        
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                            <Input label="Student Name" id="studentName" type="text" placeholder="Student Name" onChange={handleChange} name="username" value={studentData.username} error={error?.includes("name") ? error : undefined} />
                            <Input label="Email" id="studentEmail" type="email" placeholder="Email" onChange={handleChange} name="email" value={studentData.email} error={error?.includes("email") ? error : undefined} />
                            <Input label="Student LRN" id="studentLRN" type="number" placeholder="Student LRN" onChange={handleChange} name="studentLRN" value={studentData.studentLRN} error={error?.includes("LRN") || error?.includes("studentLRN") ? error : undefined} />
                            <Input label="Student ID" id="studentID" type="text" placeholder="2025-0000-ICP" onChange={handleChange} name="studentId" value={studentData.studentId} error={error?.includes("studentId") || error?.includes("Student ID") ? error : undefined} />
                            <SelectionField label="Student Strand" id="studentStrand" value={studentData.studentStrand} onChange={handleChange} isRequired={true}
                                placeholder="Select strand"
                                options={["ICT", "HRCTO", "GAS", "HUMSS", "ABM", "STEM", "AAD"]}
                            />
                            <Input label="Section" id="studentSection" type="text" placeholder="Section" onChange={handleChange} name="studentSection" value={studentData.studentSection} error={error?.includes("Section") ? error : undefined} />
                            <div className="relative">
                                <Input label="Password" id="studentPassword" type={isHidden ? "password" : "text"} placeholder="Password" onChange={handleChange} name="password" value={studentData.password} error={error?.includes("Passwords") || error?.includes("Password") ? error : undefined} />
                                <button type="button" onClick={() => setIsHidden(!isHidden)} className="absolute right-3 top-9 text-gray-500 hover:text-gray-600 focus:outline-none bg-none">
                                    {isHidden ? <EyeOff size={"20"} /> : <Eye size={"20"} />}
                                </button>
                            </div>
                            <div className="relative">
                                <Input label="Confirm Password" id="confirmPassword" type={isHidden2 ? "password" : "text"} placeholder="Confirm Password" onChange={handleChange} name="confirmPassword" value={confirmPassword} error={error?.includes("Passwords") || error?.includes("Password") ? error : undefined} />
                                <button type="button" onClick={() => setIsHidden2(!isHidden2)} className="absolute right-3 top-9 text-gray-500 hover:text-gray-600 focus:outline-none bg-none">
                                    {isHidden2 ? <EyeOff size={"20"} /> : <Eye size={"20"} />}
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex justify-end pt-6 sm:absolute sm:right-0 sm:bottom-6 sm:pt-0 sm:z-10">
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="bg-blue-800 hover:bg-blue-900 disabled:bg-gray-400 text-white font-bold py-2 px-4 rounded w-full sm:w-auto sm:min-w-40 transition-colors duration-200"
                        >
                            {isSubmitting ? 'Registering...' : 'Register Student'}
                        </button>
                    </div>
                    
                </form>
            </div>
            
            {showNotification && <NotificationCard title={notificationMessage.title} message={notificationMessage.message} onClose={() => setShowNotification(false)} />}
            {pendingFile && <ImageCropModal file={pendingFile} onConfirm={handleCropConfirm} onClose={() => setPendingFile(null)} />}
        </div>
    );
}
