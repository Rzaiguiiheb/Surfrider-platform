import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { CreateReportRequestSchema, type CreateReportRequest, type ReportReceipt } from "@ocean-pulse/shared/report";
export class ReportServiceError extends Error {
 constructor(public readonly statusCode:number, public readonly code:string, message:string){super(message);this.name="ReportServiceError";}
}
function normalize(input:unknown) {
 const parsed=CreateReportRequestSchema.safeParse(input);
 if(!parsed.success) throw new ReportServiceError(422,"VALIDATION_ERROR","Report payload is invalid.");
 const source=parsed.data, observedAt=new Date(source.observedAt);
 if(observedAt.getTime()>Date.now()+300000) throw new ReportServiceError(422,"VALIDATION_ERROR","observedAt cannot be more than five minutes in the future.");
 const location=source.location.kind==="coordinates"
  ? {kind:"coordinates" as const,coordinates:{latitude:Math.round(source.location.coordinates.latitude*1e5)/1e5,longitude:Math.round(source.location.coordinates.longitude*1e5)/1e5}}
  : {kind:"manual" as const,description:source.location.description};
 const request:CreateReportRequest={...source,description:source.description.trim(),location,observedAt:observedAt.toISOString()};
 const canonical=JSON.stringify(request);
 return {request,hash:createHash("sha256").update(canonical).digest("hex")};
}
function receipt(row:{id:string;clientReportId:string;category:string;description:string;location:Prisma.JsonValue;observedAt:Date;createdAt:Date}):ReportReceipt {
 return {id:row.id,clientReportId:row.clientReportId,category:row.category as ReportReceipt["category"],description:row.description,location:row.location as ReportReceipt["location"],observedAt:row.observedAt.toISOString(),receivedAt:row.createdAt.toISOString(),status:"received"};
}
export class ReportService {
 constructor(private readonly db:PrismaClient){}
 async create(reporterId:string,input:unknown,key:string|undefined):Promise<{receipt:ReportReceipt;replay:boolean}> {
  const value=normalize(input);
  if(!key||key!==value.request.clientReportId) throw new ReportServiceError(400,"VALIDATION_ERROR","Idempotency-Key must exactly match clientReportId.");
  try {
   const row=await this.db.report.create({data:{reporterId,clientReportId:value.request.clientReportId,payloadHash:value.hash,category:value.request.category,description:value.request.description,location:value.request.location as Prisma.InputJsonValue,observedAt:new Date(value.request.observedAt)}});
   return {receipt:receipt(row),replay:false};
  } catch(error) {
   if(!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2002") throw error;
   const existing=await this.db.report.findUnique({where:{reporterId_clientReportId:{reporterId,clientReportId:value.request.clientReportId}}});
   if(!existing) throw error;
   if(existing.payloadHash!==value.hash) throw new ReportServiceError(409,"REPORT_IDEMPOTENCY_CONFLICT","Idempotency key was already used with a different payload.");
   return {receipt:receipt(existing),replay:true};
  }
 }
 async listOwn(reporterId:string){return (await this.db.report.findMany({where:{reporterId},orderBy:{createdAt:"desc"},take:100})).map(receipt);}
 async listAll(){return (await this.db.report.findMany({orderBy:{createdAt:"desc"},take:100})).map(receipt);}
}
