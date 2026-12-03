import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { issuePasswordlessToken } from "@/server/auth/passwordless";
import { canManageSalesTeam } from "./sessionSalesPolicy";

const code = () => `EVT-${randomBytes(18).toString("base64url")}`;
const fail = (status: number) => Object.assign(new Error("EVENT_SALES_UNAVAILABLE"), {status});

export async function provisionSalesTeam(input: {entityId:string; sessionId:string; managerEmail:string; managerName?:string; createManager?:boolean; actorId:string}) {
  return prisma.$transaction(async tx => {
    const [entity, session, existingManager] = await Promise.all([
      tx.entity.findUnique({where:{id:input.entityId}}),
      tx.session.findUnique({where:{id:input.sessionId}}),
      tx.user.findUnique({where:{email:input.managerEmail.trim().toLowerCase()}}),
    ]);
    if (!entity || !session || session.endsAt < new Date()) throw fail(409);
    const manager=existingManager ?? (input.createManager && input.managerName?.trim() ? await tx.user.create({data:{email:input.managerEmail.trim().toLowerCase(),name:input.managerName.trim(),status:"ACTIVE",roles:{create:[{roleKey:"ATTENDEE"}]}}}) : null);
    if (!manager || manager.status !== "ACTIVE") throw fail(409);
    const existing = await tx.eventSalesTeam.findUnique({where:{entityId_sessionId:{entityId:entity.id,sessionId:session.id}}});
    if (existing && (existing.managerUserId !== manager.id || !existing.active)) throw fail(409);
    const team = existing ?? await tx.eventSalesTeam.create({data:{entityId:entity.id,sessionId:session.id,managerUserId:manager.id,createdByUserId:input.actorId}});
    await tx.eventSalesMember.upsert({where:{teamId_userId:{teamId:team.id,userId:manager.id}},update:{},create:{teamId:team.id,userId:manager.id,displayName:manager.name ?? entity.displayName,email:manager.email,code:code()}});
    await tx.auditLog.create({data:{actorId:input.actorId,action:"EVENT_SALES_TEAM_PROVISIONED",metadata:{teamId:team.id,entityId:entity.id,sessionId:session.id,managerUserId:manager.id,commissions:false}}});
    return team;
  });
}

export async function listSalesWorkspace(userId:string, admin=false) {
  const teams = await prisma.eventSalesTeam.findMany({where:admin?{}:{active:true,OR:[{managerUserId:userId},{members:{some:{userId,active:true}}}]} ,include:{members:true}});
  return Promise.all(teams.map(async team=> {
    const manages = admin || canManageSalesTeam(team,userId);
    const [entity, session] = await Promise.all([
      prisma.entity.findUnique({where:{id:team.entityId},select:{displayName:true}}),
      prisma.session.findUnique({where:{id:team.sessionId},select:{title:true,startsAt:true,series:{select:{slug:true,title:true}}}}),
    ]);
    const members = manages ? team.members : team.members.filter(m=>m.userId===userId);
    const rows = await prisma.order.findMany({where:{eventSalesMemberId:{in:members.map(m=>m.id)},sessionId:team.sessionId,status:"PAID"},select:{eventSalesMemberId:true,totalCents:true,lineItems:{select:{ticketTypeId:true,qty:true}}}});
    return {id:team.id,entityName:entity?.displayName,sessionId:team.sessionId,sessionTitle:session?.title ?? session?.series.title,startsAt:session?.startsAt,canManage:manages,active:team.active,members:members.map(m=>({id:m.id,canPause:manages&&m.userId!==team.managerUserId,name:m.displayName,email:manages?m.email:undefined,active:m.active,invitedAt:m.invitedAt,url:`https://www.okuhospitalitygroup.com/event-ticket/${m.code}`,orders:rows.filter(o=>o.eventSalesMemberId===m.id).length,tickets:rows.filter(o=>o.eventSalesMemberId===m.id).reduce((n,o)=>n+o.lineItems.filter(l=>l.ticketTypeId).reduce((s,l)=>s+l.qty,0),0),paidCents:rows.filter(o=>o.eventSalesMemberId===m.id).reduce((n,o)=>n+o.totalCents,0)}))};
  }));
}

export async function inviteSalesMember(input:{teamId:string;userId:string;name:string;email:string;locale:string}) {
  const team = await prisma.eventSalesTeam.findUnique({where:{id:input.teamId}});
  if (!team || !canManageSalesTeam(team,input.userId)) throw fail(403);
  const recent=await prisma.auditLog.count({where:{actorId:input.userId,action:"EVENT_SALES_TEAM_INVITED",createdAt:{gte:new Date(Date.now()-3600000)}}});
  if(recent>=20)throw fail(429);
  const email=input.email.trim().toLowerCase();
  const existing=await prisma.user.findUnique({where:{email}});
  if (existing && existing.status!=="ACTIVE") throw fail(409);
  const user=existing ?? await prisma.user.create({data:{email,name:input.name,status:"ACTIVE",roles:{create:[{roleKey:"ATTENDEE"}]}}});
  const member=await prisma.eventSalesMember.upsert({where:{teamId_userId:{teamId:team.id,userId:user.id}},update:{},create:{teamId:team.id,userId:user.id,displayName:input.name,email,code:code()}});
  if (!member.active) throw fail(409);
  if (member.invitedAt && Date.now()-member.invitedAt.getTime()<60_000) throw fail(429);
  // Use the existing verified, one-time sign-in pipeline. No host/admin role
  // is granted and the callback only exposes this user's explicit memberships.
  const result=await issuePasswordlessToken({email,requireExistingUserId:user.id,callbackUrl:"/my/event-sales",locale:input.locale});
  if (!result.issued) throw fail(503);
  await prisma.eventSalesMember.update({where:{id:member.id},data:{invitedAt:new Date()}});
  await prisma.auditLog.create({data:{actorId:input.userId,action:"EVENT_SALES_TEAM_INVITED",metadata:{teamId:team.id,sessionId:team.sessionId,memberId:member.id,commissions:false}}});
  return {sent:true};
}

export async function pauseSalesMember(teamId:string,memberId:string,userId:string){
 return prisma.$transaction(async tx=>{const team=await tx.eventSalesTeam.findUnique({where:{id:teamId}});const member=await tx.eventSalesMember.findUnique({where:{id:memberId}});if(!team||!canManageSalesTeam(team,userId)||!member||member.teamId!==teamId||member.userId===team.managerUserId)throw fail(403);await tx.eventSalesMember.update({where:{id:memberId},data:{active:false}});await tx.auditLog.create({data:{actorId:userId,action:"EVENT_SALES_MEMBER_PAUSED",metadata:{teamId,memberId,sessionId:team.sessionId}}});return {paused:true};});
}
