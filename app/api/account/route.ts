import { route } from "@/server/runtime";
import { getAccount, deleteAccount } from "@/server/handlers/account";

export const dynamic = "force-dynamic";

export const GET = route(getAccount);
export const DELETE = route(deleteAccount);
