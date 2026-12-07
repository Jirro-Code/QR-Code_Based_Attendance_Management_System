import { verifyToken, type JwtPayload } from "../utils/jwt.ts";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db/connections.ts";
import { users } from "../db/schema.ts";
import { and, eq } from "drizzle-orm";

export interface AuthenticatedRequest extends Request {
    user?: JwtPayload;
}

export const authToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try{
        const token = req.cookies?.token;
        
        if(!token){
            return res.status(401).json({message: "No token provided"});
        }
        
        const payload = await verifyToken(token);
        
        req.user = payload;
        next();
    }
    catch(e){
        console.error("Error in authToken middleware:", e);
        res.status(401).json({message: "Invalid or expired token"});
    }
}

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