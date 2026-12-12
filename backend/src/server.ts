import express from "express";
import cookieParser from "cookie-parser";
import authRoute from "./routes/authRoute.ts";
import usersRoute from "./routes/usersRoute.ts";
import eventsRoute from "./routes/eventsRoute.ts";
import attendanceRoute from "./routes/attendanceRoute.ts";
import applicationsRoute from "./routes/applicationsRoute.ts";
import officersRoute from "./routes/officersRoute.ts";
import morgan from "morgan";
import helmet from "helmet";
import cors from "cors";
import { env } from "../env.ts";

const app = express();
app.set("trust proxy", env.TRUST_PROXY);

//:method :status - :response-time ms swap this in production 
app.use(morgan("dev"));
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }}));
app.use(cors({ credentials: true, origin: ["https://www.attendscan.app", "https://attendscan.app"], methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"] }));
//app.use(cors({ credentials: true, origin: "https://localhost:5173", methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"] }));
app.use(express.json());
app.use(cookieParser());

app.get("/", (_, res) => {
  res.send("Hello, World!");
});

app.use("/api/auth", authRoute);
app.use("/api/users", usersRoute);
app.use("/api/events", eventsRoute);
app.use("/api/attendance", attendanceRoute);
app.use("/api/applications", applicationsRoute);
app.use("/api/officers", officersRoute);


export default app;