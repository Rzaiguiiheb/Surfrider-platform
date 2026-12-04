import express from "express";
import { errorHandler } from "./middleware/error.js";
import { prisma } from "./lib/prisma.js";
import { createHealthRouter } from "./routes/health.js";
import { createReportsRouter } from "./routes/reports.js";
import { ReportService } from "./reports/report-service.js";
import { createOidcTokenVerifier, type TokenVerifier } from "./auth/token-verifier.js";

export type AppDependencies = {
 checkDatabase?:()=>Promise<void>;
 healthCheckTimeoutMs?:number;
 reportService?:ReportService;
 verifyToken?:TokenVerifier;
 adminSubjects?:ReadonlySet<string>;
};
export function createApp(dependencies:AppDependencies={}) {
 const app=express();
 const checkDatabase=dependencies.checkDatabase??(async()=>{await prisma.$queryRaw`SELECT 1`;});
 app.disable("x-powered-by");
 app.use(express.json({limit:"32kb"}));
 app.use("/health",createHealthRouter({checkDatabase,timeoutMs:dependencies.healthCheckTimeoutMs??2000}));
 if(dependencies.reportService||dependencies.verifyToken) {
  if(!dependencies.reportService||!dependencies.verifyToken) throw new Error("ReportService and verifyToken must be provided together.");
  app.use("/api/reports",createReportsRouter({service:dependencies.reportService,verifyToken:dependencies.verifyToken,adminSubjects:dependencies.adminSubjects??new Set()}));
 } else {
  const issuer=process.env.AUTH_ISSUER, audience=process.env.AUTH_AUDIENCE, jwksUrl=process.env.AUTH_JWKS_URL;
  if(issuer&&audience&&jwksUrl) {
   app.use("/api/reports",createReportsRouter({service:new ReportService(prisma),verifyToken:createOidcTokenVerifier({issuer,audience,jwksUrl}),adminSubjects:new Set((process.env.ADMIN_SUBJECTS??"").split(",").map(v=>v.trim()).filter(Boolean))}));
  }
 }
 app.use(errorHandler);
 return app;
}
