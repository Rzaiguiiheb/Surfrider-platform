import "dotenv/config";
import { z } from "zod";
const optionalEnv=<T extends z.ZodTypeAny>(schema:T)=>z.preprocess(value=>value===""?undefined:value,schema.optional());
const environmentSchema=z.object({
 NODE_ENV:z.enum(["development","test","production"]).default("development"),
 PORT:z.coerce.number().int().min(1).max(65535).default(3001),
 DATABASE_URL:z.string().min(1,"DATABASE_URL is required"),
 HEALTH_CHECK_TIMEOUT_MS:z.coerce.number().int().min(100).max(10000).default(2000),
 AUTH_ISSUER:optionalEnv(z.string().url()),
 AUTH_AUDIENCE:optionalEnv(z.string().min(1)),
 AUTH_JWKS_URL:optionalEnv(z.string().url()),
 ADMIN_SUBJECTS:optionalEnv(z.string()),
}).superRefine((v,ctx)=>{
 const n=[v.AUTH_ISSUER,v.AUTH_AUDIENCE,v.AUTH_JWKS_URL].filter(Boolean).length;
 if(n!==0&&n!==3) ctx.addIssue({code:"custom",message:"AUTH_ISSUER, AUTH_AUDIENCE and AUTH_JWKS_URL must be configured together."});
});
export type Environment=z.infer<typeof environmentSchema>;
export function loadEnvironment(source:NodeJS.ProcessEnv=process.env):Environment {
 const parsed=environmentSchema.safeParse(source);
 if(!parsed.success) throw new Error("Invalid environment configuration: "+parsed.error.issues.map(i=>i.path.join(".")+": "+i.message).join("; "));
 return parsed.data;
}
