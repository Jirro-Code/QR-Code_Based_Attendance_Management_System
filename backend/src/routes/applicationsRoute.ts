import { Router } from "express";
import {
    approveApplication,
    checkRegisteredAccountDuplicates,
    deleteRejectedApplication,
    getApplicationDetails,
    getApplicationSubmissionLimit,
    listApplications,
    rejectApplication,
    retryRejectionEmail,
    submitAdminApplication,
    submitStudentApplication,
} from "../controllers/applicationsController.ts";
import { authAdminToken, authToken, requireActiveAdmin } from "../middlewares/authToken.ts";
import { applicationImageUpload, handleApplicationImageUploadError } from "../middlewares/upload.ts";
import { validateParams } from "../middlewares/validation.ts";
import { z } from "zod";
import { prepareDeviceRequest } from "../services/deviceSecurity.ts";
import type { NextFunction, Request, Response } from "express";

const router = Router();
const applicationIdParams = z.object({
    type: z.enum(["student", "admin"]),
    id: z.uuid("Invalid application ID."),
});

const prepareApplicationDevice = async (req: Request, res: Response, next: NextFunction) => {
    try {
        res.locals.applicationDeviceId = await prepareDeviceRequest(req, res);
        next();
    } catch (error) {
        console.error("Unable to prepare application device:", error);
        res.status(500).json({ message: "Unable to identify this device. Please try again." });
    }
};

router.get("/submission-limit", prepareApplicationDevice, getApplicationSubmissionLimit);
router.get("/check-registered-accounts", checkRegisteredAccountDuplicates);

router.post(
    "/student",
    prepareApplicationDevice,
    applicationImageUpload.fields([
        { name: "profilePicture", maxCount: 1 },
        { name: "idPicture", maxCount: 1 },
    ]),
    handleApplicationImageUploadError,
    submitStudentApplication,
);
router.post(
    "/admin",
    prepareApplicationDevice,
    applicationImageUpload.fields([
        { name: "profilePicture", maxCount: 1 },
        { name: "idPicture", maxCount: 1 },
    ]),
    handleApplicationImageUploadError,
    submitAdminApplication,
);

router.use(authToken, authAdminToken, requireActiveAdmin);
router.get("/:type", listApplications);
router.get("/:type/:id", validateParams(applicationIdParams), getApplicationDetails);
router.post("/:type/:id/approve", validateParams(applicationIdParams), approveApplication);
router.post("/:type/:id/reject", validateParams(applicationIdParams), rejectApplication);
router.post("/:type/:id/retry-email", validateParams(applicationIdParams), retryRejectionEmail);
router.delete("/:type/:id", validateParams(applicationIdParams), deleteRejectedApplication);

export default router;
