import { Router } from "express";
import { createBearerAuthenticator, type TokenVerifier } from "../auth/token-verifier.js";
import { ReportService, ReportServiceError } from "../reports/report-service.js";
export function createReportsRouter(deps:{service:ReportService;verifyToken:TokenVerifier;adminSubjects:ReadonlySet<string>}) {
 const router=Router(), authenticate=createBearerAuthenticator(deps.verifyToken);
 router.use(async(req,res,next)=>{try{res.locals.identity=await authenticate(req.header("authorization"));next();}catch{res.status(401).json({error:{code:"AUTHENTICATION_REQUIRED",message:"A valid access token is required."}});}});
 router.post("/",async(req,res,next)=>{try{const identity=res.locals.identity as {subject:string};const result=await deps.service.create(identity.subject,req.body,req.header("idempotency-key"));res.status(result.replay?200:201).json(result.receipt);}catch(error){if(error instanceof ReportServiceError)res.status(error.statusCode).json({error:{code:error.code,message:error.message}});else next(error);}});
 router.get("/me",async(_req,res,next)=>{try{const identity=res.locals.identity as {subject:string};res.status(200).json(await deps.service.listOwn(identity.subject));}catch(error){next(error);}});
 router.get("/admin",async(_req,res,next)=>{const identity=res.locals.identity as {subject:string};if(!deps.adminSubjects.has(identity.subject)){res.status(403).json({error:{code:"FORBIDDEN",message:"Admin access is required."}});return;}try{res.status(200).json(await deps.service.listAll());}catch(error){next(error);}});
 return router;
}
