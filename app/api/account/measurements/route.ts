import { route } from "@/server/runtime";
import { updateMeasurements } from "@/server/handlers/account";

export const dynamic = "force-dynamic";

export const PUT = route(updateMeasurements);
