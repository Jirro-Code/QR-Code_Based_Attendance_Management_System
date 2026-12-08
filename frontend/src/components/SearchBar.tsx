import { Search, SlidersHorizontal, X } from "lucide-react";
import { useRef, useState } from "react";

type SearchBarProps = {
    handleSearch: () => void;
    setSearchQuery: (query: string) => void;
    searchQuery: string;
    isOnSearch: boolean;
    handleClearSearch: () => void;
    handleFilterClick?: () => void;
    placeholder?: string;
    showSubmit?: boolean;
};

export const SearchBar = ({ handleSearch, setSearchQuery, searchQuery, isOnSearch, handleClearSearch, handleFilterClick, placeholder = "Search...", showSubmit = true }: SearchBarProps) => {
    const [isFocused, setIsFocused] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    
    const preventBlur = (e: React.PointerEvent) => e.preventDefault();
    
    const onSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleSearch();
        inputRef.current?.blur();
    };
    
    return(
        <form className="flex w-full items-center gap-2" onSubmit={onSubmit}>
            <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search</span>
                <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                    ref={inputRef}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    type="text"
                    value={searchQuery}
                    placeholder={placeholder}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm outline-none transition focus:border-slate-600 focus:ring-2 focus:ring-slate-200"
                />
                {isOnSearch && (
                    <button
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        type="button"
                        onPointerDown={preventBlur}
                        onClick={handleClearSearch}
                    >
                        <X size={15} />
                    </button>
                )}
            </label>
            {showSubmit && (!isOnSearch || isFocused) && (
                <button
                    type="submit"
                    onPointerDown={preventBlur}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                    Search
                </button>
            )}
            {handleFilterClick && isOnSearch && !isFocused && (
                <button
                    aria-label="Open filters"
                    onClick={handleFilterClick}
                    type="button"
                    onPointerDown={preventBlur}
                    className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                    <SlidersHorizontal className="h-5 w-5" />
                </button>
            )}
        </form>
    )
}