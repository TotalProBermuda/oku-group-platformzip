import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest,{params}:{params:Promise<{code:string}>}) {
  const {code}=await params;
  const member=await prisma.eventSalesMember.findUnique({where:{code},include:{team:true}});
  if (!member?.active || !member.team.active) return new NextResponse(null,{status:404});
  const session=await prisma.session.findUnique({where:{id:member.team.sessionId},select:{id:true,series:{select:{slug:true}}}});
  if (!session) return new NextResponse(null,{status:404});
  const raw=req.cookies.get("oku_locale")?.value;
  const locale=raw==="es"||raw==="pt"?raw:"en";
  // Replit's request URL can use the internal localhost origin behind its
  // proxy. Public ticket links must use the configured guest-facing origin.
  const target=new URL(`/${locale}/checkout/${session.series.slug}`,process.env.NEXT_PUBLIC_APP_URL ?? "https://www.okuhospitalitygroup.com");
  target.searchParams.set("sessionId",session.id);
  target.searchParams.set("eventSalesCode",code);
  return NextResponse.redirect(target,307);
}
