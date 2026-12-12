import { ChevronRight, ChevronLeft} from "lucide-react";
import { useState, useEffect } from "react";
import { CancelButton } from "./Button";
import { type Event, getStudentEvents } from "../services/events.ts";
import { getAllEvents } from "../services/events.ts";
import { ApiError } from "../services/error.ts";
import { EventDayViewCard } from "./cards/ViewCards/EventDayViewCard.tsx";
import { getManilaDate } from "../utils/eventSchedule.ts";

type CalendarProps = {
    isAdmin: boolean;
    isArchived?: boolean;
    refreshEvents: Event[];
    onClose?: () => void;
    studentId?: string;
};

export const Calendar = ({ isAdmin, studentId, isArchived, onClose, refreshEvents }: CalendarProps) => {
    const [events, setEvents] = useState<Event[]>([]);
    const [currentMonth, setCurrentMonth] = useState(() => Number(getManilaDate().split("-")[1]));
    const [currentYear, setCurrentYear] = useState(() => Number(getManilaDate().split("-")[0]));
    const [error, setError] = useState<string>("");
    const [selectedDay, setSelectedDay] = useState<number | null>(null);
    
    useEffect(() => {
        const fetchEvents = async () => {
            try {
                if (studentId) {
                    const response = await getStudentEvents(studentId);
                    setEvents(response.events as Event[]);
                } else {
                    const response = await getAllEvents();
                    setEvents(response.events as Event[]);
                }
            } catch (cause) {
                if (cause instanceof ApiError && cause.status === 404) {
                    setEvents([]);
                    return;
                }
                setError(cause instanceof ApiError ? cause.message : "Failed to fetch events.");
                console.error("Error fetching calendar events:", cause);
            }
        };
        void fetchEvents();
    }, [refreshEvents]);
    
    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    
    const daysInMonth = (month: number, year: number) => {
        return new Date(year, month, 0).getDate();
    };
    
    const getFirstDayOfMonth = (month: number, year: number) => {
        return new Date(year, month - 1, 1).getDay();
    };
    
    const getEventsForDay = (day: number, month: number, year: number) => {
        return events.filter((event) => {
            const [eventYear, eventMonth, eventDay] = event.eventDate.split("-").map(Number);
            return (
                !isArchived ? ( 
                    isAdmin ?(
                        eventDay === day &&
                        eventMonth === month &&
                        eventYear === year &&
                        !event.isArchived
                    ) 
                    : 
                    (
                        eventDay === day &&
                        eventMonth === month &&
                        eventYear === year &&
                        event.eventDate >= getManilaDate() &&
                        !event.isArchived
                    ) 
                )
                :                
                (
                    eventDay === day &&
                    eventMonth === month &&
                    eventYear === year &&
                    event.isArchived
                )
            );
        });
    };
    
    const isToday = (day: number, month: number, year: number) => {
        const [todayYear, todayMonth, todayDay] = getManilaDate().split("-").map(Number);
        return (
            todayDay === day &&
            todayMonth === month &&
            todayYear === year
        );
    };
    
    const renderCalendarDays = (month: number, year: number) => {
        const daysInCurrentMonth = daysInMonth(month, year);
        const firstDayOfMonth = getFirstDayOfMonth(month, year);
        const days = [];
        
        for (let i = 0; i < firstDayOfMonth; i++) {
            days.push(
                <div
                    key={`empty-start-${i}`}
                    className="h-10 max-md:h-9 sm:h-12 lg:h-14 xl:h-16 flex items-center justify-center text-sm max-md:text-xs rounded-lg max-md:rounded-md border border-slate-200 bg-white hover:bg-gray-100 p-6 max-md:p-1 text-left shadow-sm"
                />
            );
        }
        
        for (let i = 1; i <= daysInCurrentMonth; i++) {
            const dayEvents = getEventsForDay(i, month, year);
            const eventCount = dayEvents.length;
            const today = isToday(i, month, year);
            
            days.push(
                <div key={`day-${i}`} onClick={() => setSelectedDay(i)}
                    className={`relative flex h-10 max-md:h-9 sm:h-12 lg:h-14 xl:h-16 items-center justify-center text-sm max-md:text-xs rounded-lg max-md:rounded-md border p-6 max-md:p-1 text-left shadow-sm ${
                        today ? `border-slate-400 ${isArchived ? "bg-gray-200 hover:bg-gray-300" : "bg-blue-100 hover:bg-blue-200"} font-semibold underline` : "border-slate-200 bg-white hover:bg-gray-100" } ${
                        eventCount > 0 ? "cursor-pointer" : "cursor-default" }
                    }`} >
                    {i}
                    {eventCount > 0 && (
                        <div className="absolute top-0 right-0 w-7 h-7 max-md:w-5 max-md:h-5 lg:h-10 lg:w-10 xl:h-13 xl:w-13 overflow-hidden rounded-tr-lg pointer-events-none">
                            <div className={`absolute ${ isArchived ? "border-t-gray-500" : "border-t-blue-900" } top-0 right-0 w-0 h-0 border-t-27 border-l-27 max-md:border-t-19 max-md:border-l-19 lg:border-t-32 lg:border-l-32 xl:border-t-35 xl:border-l-35 border-l-transparent`} />
                            <span className={`absolute top-0.5 right-0.5 text-white text-[10px] max-md:text-[9px] lg:text-[12px] xl:text-[14px] font-semibold leading-none`}>
                                {eventCount > 9 ? "9+" : eventCount}
                            </span>
                        </div>
                    )}
                </div>
                
            );
        }
        
        return days;
    };
    
    const handlePrevMonth = () => {
        if (currentMonth === 1) {
            setCurrentMonth(12);
            setCurrentYear((a) => a - 1);
        } else {
            setCurrentMonth((b) => b - 1);
        }
    };
    
    const handleNextMonth = () => {
        if (currentMonth === 12) {
            setCurrentMonth(1);
            setCurrentYear((a) => a + 1);
        } else {
            setCurrentMonth((b) => b + 1);
        }
    };
    
    const selectedDayEvents =
        selectedDay !== null ? getEventsForDay(selectedDay, currentMonth, currentYear) : [];
    
    return (
        <div className="flex justify-center flex-col items-center mt-5 mb-5">
            <div className={`${isArchived ? "bg-gray-500" : "bg-blue-900"} rounded-t-lg shadow-md pt-4 pr-4 pl-4 w-full flex justify-between items-center relative`}>
                <div className="absolute top-4 right-2 flex justify-end">
                    <CancelButton onClose={onClose!} color="white" />
                </div>
                <h2 className="text-xl max-md:text-base max-md:pr-8 font-semibold mb-4 text-white">
                    {monthNames[currentMonth - 1]} {currentYear}
                </h2>
            </div>
            <div className="bg-white rounded-b-lg shadow-md p-1.5 w-full">
                {error && <p className="text-red-600 text-sm mb-2">{error}</p>}
                <div className="flex justify-center items-center gap-2 max-md:gap-1 mb-4">
                    <button className="max-md:w-5 max-md:h-10 max-md:flex max-md:items-center max-md:justify-center max-md:shrink-0" onClick={handlePrevMonth}>
                        <ChevronLeft className="w-5 h-5 max-md:w-4 max-md:h-4" />
                    </button>
                    
                    <div className="w-full max-md:min-w-0 grid grid-cols-7 gap-2 max-md:gap-1">
                        <div className="font-semibold text-center text-xs sm:text-sm">Sun</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Mon</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Tue</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Wed</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Thu</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Fri</div>
                        <div className="font-semibold text-center text-xs sm:text-sm">Sat</div>
                        
                        {renderCalendarDays(currentMonth, currentYear)}
                    </div>
                    
                    <button className="max-md:w-5 max-md:h-10 max-md:flex max-md:items-center max-md:justify-center max-md:shrink-0" onClick={handleNextMonth}>
                        <ChevronRight className="w-5 h-5 max-md:w-4 max-md:h-4" />
                    </button>
                </div>
            </div>
            
            {selectedDay !== null && selectedDayEvents.length > 0 && <EventDayViewCard {...{  isArchived, setSelectedDay, monthNames, currentMonth, selectedDay, currentYear, selectedDayEvents }} />}
        </div>
    );
};