const getCurrentPhtYear = () => Number(new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila",
    year: "numeric",
}).format(new Date()));

export const isValidEmployeeId = (employeeId: string) => {
    const match = /^ICPSMB-(\d{4})-\d{4}$/.exec(employeeId);
    if (!match) return false;
    const year = Number(match[1]);
    return year >= 2014 && year <= getCurrentPhtYear();
};
