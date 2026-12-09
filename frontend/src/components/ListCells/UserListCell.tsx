import { type User } from "../../services/users";
import { Archive, ArchiveRestore, Eye, SquarePen } from "lucide-react";

type ListCellProps = {
    user: Partial<User>;
    number: number;
    onArchive?: () => void;
    onRestore?: () => void;
    onLoadView: () => void;
    onEdit?: () => void;
    selected?: boolean;
    onToggleSelection?: () => void;
};

export const UserListCell = ({ user, number, onArchive, onRestore, onLoadView, onEdit, selected = false, onToggleSelection }: ListCellProps) => {
    return (
        <tr onClick={onLoadView} className={`cursor-pointer align-middle transition-colors hover:bg-slate-100 ${selected ? "bg-slate-100" : number % 2 === 0 ? "bg-white" : "bg-slate-50/60"}`}>
            {onToggleSelection && (
                <td className="px-4 py-4">
                    <input
                        type="checkbox"
                        aria-label={`Select ${user.username ?? "student"}`}
                        checked={selected}
                        onClick={(event) => event.stopPropagation()}
                        onChange={onToggleSelection}
                        className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                    />
                </td>
            )}
            <td className="px-4 py-4 text-slate-500">{number}</td>
            <td className="px-4 py-4">
                <p className="font-semibold text-slate-900">{user.username ?? "—"}</p>
            </td>
            <td className="px-4 py-4 text-slate-700">{user.studentId ?? "—"}</td>
            <td className="px-4 py-4 text-slate-700">{user.studentLRN ?? "—"}</td>
            <td className="px-4 py-4 text-slate-700">{user.email ?? "—"}</td>
            <td className="px-4 py-4 text-slate-700">{user.studentStrand ?? "Unassigned"}</td>
            <td className="px-4 py-4 text-slate-700">{user.studentSection ?? "Unassigned"}</td>
            <td className="px-4 py-4">
                <div className="flex gap-2 whitespace-nowrap">
                    <button aria-label={`View ${user.username ?? "student"}`} onClick={(event) => { event.stopPropagation(); onLoadView(); }} className="rounded-md border border-slate-300 p-1.5 text-blue-900 hover:bg-slate-50">
                        <Eye size={16} />
                    </button>
                    {onEdit && (
                        <button aria-label={`Edit ${user.username ?? "student"}`} onClick={(event) => { event.stopPropagation(); onEdit(); }} className="rounded-md border border-slate-300 p-1.5 text-blue-900 hover:bg-slate-50">
                            <SquarePen size={16} />
                        </button>
                    )}
                    {onArchive && (
                        <button aria-label={`Archive ${user.username ?? "student"}`} onClick={(event) => { event.stopPropagation(); onArchive(); }} className="rounded-md border border-slate-300 p-1.5 text-red-800 hover:bg-slate-50">
                            <Archive size={16} />
                        </button>
                    )}
                    {onRestore && (
                        <button aria-label={`Restore ${user.username ?? "student"}`} onClick={(event) => { event.stopPropagation(); onRestore(); }} className="rounded-md border border-slate-300 p-1.5 text-green-900 hover:bg-slate-50">
                            <ArchiveRestore size={16} />
                        </button>
                    )}
                </div>
            </td>
        </tr>
    );
};