import { NextRequest,NextResponse } from "next/server";
import { z } from "zod/v3";
import { prisma } from "@/lib/prisma";
import { requireAdminRoles } from "@/server/auth/adminGuard";
import { listSalesWorkspace,provisionSalesTeam } from "@/server/events/sessionSalesService";
const input=z.object({entityId:z.string().min(1),sessionId:z.string().min(1),managerEmail:z.string().email(),managerName:z.string().trim().max(120).optional(),createManager:z.boolean().default(false)});
export async function GET(req:NextRequest){try{const auth=await requireAdminRoles(req,["SUPERADMIN"]);const [teams,entities,sessions]=await Promise.all([listSalesWorkspace(auth.userId,true),prisma.entity.findMany({select:{id:true,displayName:true},orderBy:{displayName:"asc"}}),prisma.session.findMany({where:{endsAt:{gt:new Date()}},select:{id:true,title:true,startsAt:true,series:{select:{title:true}}},orderBy:{startsAt:"asc"}})]);return NextResponse.json({teams,entities,sessions});}catch(e){return NextResponse.json({error:"EVENT_SALES_UNAVAILABLE"},{status:(e as {status?:number}).status??500});}}
export async function POST(req:NextRequest){try{const auth=await requireAdminRoles(req,["SUPERADMIN"]);const parsed=input.safeParse(await req.json());if(!parsed.success)return NextResponse.json({error:"INVALID_INPUT"},{status:400});const team=await provisionSalesTeam({...parsed.data,actorId:auth.userId});return NextResponse.json({team});}catch(e){return NextResponse.json({error:"EVENT_SALES_UNAVAILABLE"},{status:(e as {status?:number}).status??500});}}
