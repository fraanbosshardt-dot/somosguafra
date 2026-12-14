import type { Db } from "./ledger";
import { COMMUNICATION_CONSENT_VERSION, type CommunicationChoices, NO_OPTIONAL_EMAIL } from "@/lib/communication-preferences";
export async function saveCommunicationPreferences(db: Db, userId: string, choices: CommunicationChoices, source = "settings") {
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`optional-mail:${userId}`}))`;
    const user = await tx.user.findUnique({where:{id:userId},select:{deletedAt:true,suspendedAt:true}});
    if (!user || user.deletedAt || user.suspendedAt) return false;
    await tx.communicationPreference.upsert({where:{userId},create:{userId,...choices,consentVersion:COMMUNICATION_CONSENT_VERSION},update:{...choices,consentVersion:COMMUNICATION_CONSENT_VERSION}});
    await tx.auditLog.create({data:{userId,action:"communications.preferences",meta:{...choices,source,version:COMMUNICATION_CONSENT_VERSION}}});
    // Retirar una categoría cancela solo esa categoría; guardar otras opciones no borra la cola.
    if (!choices.tips || !choices.news) {
      const categories = !choices.tips && !choices.news ? {} : { OR: [
        ...(!choices.tips ? [{dedupeKey:{endsWith:"/setup"}},{dedupeKey:{endsWith:"/first-use"}}] : []),
        ...(!choices.news ? [{dedupeKey:{contains:"/news/"}}] : []),
      ] };
      await tx.emailOutbox.updateMany({where:{to:(await tx.user.findUniqueOrThrow({where:{id:userId},select:{email:true}})).email,purpose:"marketing",sentAt:null,deliveryState:{in:["queued","sending"]},...categories},data:{deliveryState:"suppressed",deliveryToken:null,lastError:"preferences-changed"}});
    }
    return true;
  });
}
export const unsubscribeOptionalEmail = (db: Db, userId: string) => saveCommunicationPreferences(db,userId,NO_OPTIONAL_EMAIL,"unsubscribe");
