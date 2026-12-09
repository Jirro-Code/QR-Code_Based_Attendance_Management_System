import { verifyToken, type JwtPayload } from "../utils/jwt.ts";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db/connections.ts";
import { attendanceOfficers, users } from "../db/schema.ts";
import { and, eq } from "drizzle-orm";
import { getAssignedOfficerEvents, getOfficerEventAccessState, type OfficerAccessibleEvent } from "../services/officerAccess.ts";
import type { AttendanceOfficer } from "../db/schema.ts";

export interface AuthenticatedRequest extends Request {
    user?: JwtPayload;
}

export interface OfficerAuthenticatedRequest extends AuthenticatedRequest {
    officer?: AttendanceOfficer;
    accessibleEvents?: OfficerAccessibleEvent[];
}

export const authToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try{
        const token = req.cookies?.token;
        
        if(!token){
            return res.status(401).json({message: "No token provided"});
        }
        
        const payload = await verifyToken(token);
        if (payload.role !== "user" && payload.role !== "admin") {
            return res.status(403).json({message: "Access denied for this account type."});
        }
        
        req.user = payload;
        next();
    }
    catch(e){
        console.error("Error in authToken middleware:", e);
        res.status(401).json({message: "Invalid or expired token"});
    }
}

export const authOfficerToken = async (req: OfficerAuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: "No token provided" });

    let payload: JwtPayload;
    try {
        payload = await verifyToken(token);
    } catch (error) {
        console.error("Error verifying attendance officer token:", error);
        return res.status(401).json({ message: "Invalid or expired officer session." });
    }
    if (payload.role !== "officer") {
        return res.status(403).json({ message: "Attendance officers only." });
    }

    try {
        const officer = await db.query.attendanceOfficers.findFirst({
            where: and(eq(attendanceOfficers.id, payload.id), eq(attendanceOfficers.isArchived, false)),
        });
        if (!officer) {
            return res.status(403).json({ message: "This officer account is unavailable." });
        }

        const assignedEvents = await getAssignedOfficerEvents(officer.id);
        const access = getOfficerEventAccessState(assignedEvents);
        if (access.accessibleEvents.length === 0) {
            return res.status(403).json({ message: "Officer access is only available from one hour before an assigned event until it ends." });
        }

        req.user = payload;
        req.officer = officer;
        req.accessibleEvents = access.accessibleEvents;
        return next();
    } catch (error) {
        console.error("Error verifying attendance officer access:", error);
        return res.status(500).json({ message: "Unable to verify attendance officer access." });
    }
};

export const requireOfficerEventAccess = (req: OfficerAuthenticatedRequest, eventId: string) =>
    req.accessibleEvents?.some((event) => event.id === eventId) ?? false;

export const authAdminToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try{
        const token = req.cookies?.token;
        
        if(!token){
            return res.status(401).json({message: "No token provided"});
        }
        
        const payload = await verifyToken(token);
        
        if(payload.role !== "admin"){
            return res.status(403).json({message: "Access denied. Admins only."});
        }
        
        req.user = payload;
        next();
    }
    catch(e){
        console.error("Error in authAdminToken middleware:", e);
        res.status(401).json({message: "Invalid or expired token"});
    }
}

export const requireActiveAdmin = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        if (!req.user?.id) {
            return res.status(401).json({ message: "Authentication is required." });
        }

        const admin = await db.query.users.findFirst({
            where: and(eq(users.id, req.user.id), eq(users.role, "admin"), eq(users.isArchived, false)),
            columns: { id: true },
        });
        if (!admin) {
            return res.status(403).json({ message: "Only active administrator accounts can manage applications." });
        }
        return next();
    } catch (error) {
        console.error("Error verifying administrator access:", error);
        return res.status(500).json({ message: "Unable to verify administrator access." });
    }
};