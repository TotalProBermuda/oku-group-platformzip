import EventSalesWorkspace from "@/components/account/EventSalesWorkspace";
import {getOptionalSession} from "@/server/auth/session";
import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function Page(){if(!await getOptionalSession())redirect("/login?callbackUrl=/my/event-sales");return <EventSalesWorkspace/>;}
