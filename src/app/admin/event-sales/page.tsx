import EventSalesWorkspace from "@/components/account/EventSalesWorkspace";
import {getOptionalSession} from "@/server/auth/session";
import {notFound} from "next/navigation";
export const dynamic="force-dynamic";
export default async function Page(){const auth=await getOptionalSession();if(!auth?.roles.includes("SUPERADMIN"))notFound();return <EventSalesWorkspace admin/>;}
