import express from "express";
import { join } from "node:path";
import { errorHandler } from "./middleware/error.js";
import { prisma } from "./lib/prisma.js";
import { createHealthRouter } from "./routes/health.js";
import { createReportsRouter } from "./routes/reports.js";
import { createSurfRouter } from "./routes/surf.js";
import { ReportService } from "./reports/report-service.js";
import { createOidcTokenVerifier, type TokenVerifier } from "./auth/token-verifier.js";

export type AppDependencies = {
 checkDatabase?:()=>Promise<void>;
 healthCheckTimeoutMs?:number;
 fetchInternet?:typeof fetch;
 reportService?:ReportService;
 verifyToken?:TokenVerifier;
 adminSubjects?:ReadonlySet<string>;
 webDistPath?:string;
};
export function createApp(dependencies:AppDependencies={}) {
 const app=express();
 const checkDatabase=dependencies.checkDatabase??(async()=>{await prisma.$queryRaw`SELECT 1`;});
 app.disable("x-powered-by");
 app.use(express.json({limit:"32kb"}));
 app.use("/health",createHealthRouter({checkDatabase,timeoutMs:dependencies.healthCheckTimeoutMs??2000,fetchInternet:dependencies.fetchInternet??fetch}));
 const configured=[process.env.AUTH_ISSUER,process.env.AUTH_AUDIENCE,process.env.AUTH_JWKS_URL].every(Boolean);
 const verifyToken=dependencies.verifyToken??(configured
  ? createOidcTokenVerifier({issuer:process.env.AUTH_ISSUER!,audience:process.env.AUTH_AUDIENCE!,jwksUrl:process.env.AUTH_JWKS_URL!})
  : async()=>{throw new Error("Authentication provider is not configured.");});
 const service=dependencies.reportService??new ReportService(prisma);
 const adminSubjects=dependencies.adminSubjects??new Set((process.env.ADMIN_SUBJECTS??"").split(",").map(v=>v.trim()).filter(Boolean));
 app.use("/api/reports",createReportsRouter({service,verifyToken,adminSubjects}));
 app.use("/api/surf",createSurfRouter({database:prisma,verifyToken}));
 if(dependencies.webDistPath){
  const directory=dependencies.webDistPath;
  app.get('/.vite/manifest.json',(_req,res)=>res.sendFile(join(directory,'.vite','manifest.json'),{dotfiles:'allow'}));
  app.use(express.static(directory,{index:false}));
  app.use((req,res,next)=>{if(req.method!=='GET'||/^\/(api|health)(\/|$)/.test(req.path)||!req.accepts('html')){next();return;}res.sendFile(join(directory,'index.html'));});
 }
 app.use(errorHandler);
 return app;
}
