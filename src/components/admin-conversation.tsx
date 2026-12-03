import { SupportHistory } from "@/components/support-history";
import { AdminSections } from "@/components/admin-sections";
import { can } from "@/server/admin-team";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { CaseTools } from "@/components/support-inbox";
import { SupportThread } from "@/components/support-thread";
import { ActionForm, Submit } from "@/components/forms";
import { adminChatStateAction } from "@/app/actions/chat-admin";
import { ADMIN_CASE_STATUS } from "@/lib/chat-help";
import { SupportComposer } from "@/components/support-composer";
import { activeSupportTeam } from "@/server/support-operations";
import { SupportRefresh } from "@/components/support-refresh";
import { savedReplies } from "@/server/settings";
import { botChatStatus } from "@/lib/chat-session";
export async function AdminConversation({
  params, siteOnly = false,
}: {
  params: Promise<{ kind: string; id: string }>;
  siteOnly?: boolean;
}) {
  const admin = await requireAdmin(siteOnly ? "view" : "support");
  const { kind, id } = await params,
    db = getDb();
  if (!["contact", "ticket", "bot"].includes(kind) || (siteOnly && kind !== "contact")) notFound();
  if (kind === "bot") {
    const chat = await db.chatSession.findUnique({
      where: { id },
      include: { messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    });
    if (!chat) notFound();
    if (chat.contactId) redirect(`/admin/soporte/contact/${chat.contactId}`);
    const status = botChatStatus(chat.botResolved, chat.updatedAt);
    return (
      <>
        <Link className="lnk" href="/admin/soporte?canal=bot">
          ← Conversaciones
        </Link>
        <SupportRefresh />
        <div className="card adm-case-card">
          <h1>{chat.code}</h1>
          <p className="sub">
            Atención automática ·{" "}
            {status === "RESOLVED" ? "Resuelta por la persona" : status === "CLOSED" ? "Finalizada por inactividad" : "Sin derivación"}.
            La persona puede pedir atención del equipo desde Guafra.
          </p>
          <SupportHistory lastMessage={chat.messages.at(-1)?.id}><SupportThread
            body=""
            messages={chat.messages}
            skipInitial
            internal
          /></SupportHistory>
        </div>
      </>
    );
  }
  const c =
    kind === "contact"
      ? await db.contactMessage.findUnique({
          where: { id },
          include: {
            chatSession: true,
            messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          },
        })
      : await db.supportTicket.findUnique({
          where: { id },
          include: {
            user: true,
            messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          },
        });
  if (!c) notFound();
  const isSite = kind === "contact" && "chatSession" in c && !c.chatSession;
  if (siteOnly && !isSite) notFound();
  if (!siteOnly && isSite) redirect(`/admin/consultas/${id}`);
  const writable = can(admin.role,"support");
  const editing=await db.supportReplyLease.findFirst({where:{id:`${kind}/${id}`,expiresAt:{gt:new Date()}},select:{ownerEmail:true}});
  const name = "name" in c ? c.name : c.user.name,
    email = "email" in c ? c.email : c.user.email,
    chat = "chatSession" in c && !!c.chatSession;
  return (
    <>
      <div className="adm-inbox-toolbar"><Link className="lnk" href={isSite ? "/admin/consultas" : "/admin/soporte"}>
        ← {isSite ? "Consultas del sitio" : "Conversaciones"}
      </Link>
      <SupportRefresh /></div>
      <div className="card adm-case-card">
        <p className="sub">
          {c.code} · {isSite ? "Formulario del sitio" : chat ? "Chat con el equipo" : "Ayuda de la app"} · {ADMIN_CASE_STATUS[c.status]}
        </p>
        <h1 style={{ overflowWrap: "anywhere" }}>{c.subject}</h1>
        <p>
          {name} · {email}
        </p>
        <p className="sub">
          {c.userId
            ? "Cuenta vinculada; verificá identidad antes de cambios sensibles."
            : "Visitante: el correo indicado no acredita identidad."}
        </p>
        <AdminSections items={[{id:"conversacion",label:writable?"Conversación y respuesta":"Conversación",content:<div className={writable?"adm-case-workbench":undefined}><section>
        <h2 className="adm-section-title" id="historial">Historial de la conversación</h2>
        <SupportHistory lastMessage={c.messages.at(-1)?.id}><SupportThread
          body={c.body}
          reply={c.reply}
          messages={c.messages}
          skipInitial={chat}
          internal
        /></SupportHistory>
        </section><section>{writable && <>
        <h2 className="adm-section-title" id="respuesta">Responder al cliente</h2>
        <div>{editing && editing.ownerEmail.toLowerCase() !== admin.email.toLowerCase() && <p className="notice">{editing.ownerEmail} está preparando una respuesta. La reserva es temporal.</p>}</div>
        <SupportComposer key={`composer/${kind}/${id}`} kind={kind as "contact"|"ticket"} id={id} revision={c.updatedAt.toISOString()}
          name={name.split(" ")[0]} code={c.code} area={"area" in c && c.area!=="soporte" ? c.area : /contrase|correo|acceso|sesión/i.test(c.subject)?"acceso":"soporte"} replies={await savedReplies(db)}/>
        </>}
        </section></div>},{id:"gestion",label:"Responsable y estado",content:<>{writable ? <div className="adm-case-management-layout"><section>
        <CaseTools
          kind={kind as "contact" | "ticket"}
          id={id}
          assignedTo={c.assignedTo}
          revision={c.updatedAt.toISOString()} me={admin.email} team={await activeSupportTeam(db)}
        />

        </section><section className="adm-case-state"><h2 className="adm-section-title" id="estado-caso">Estado y cierre del caso</h2>
        <ul className="adm-case-guide"><li><b>Esperando al cliente:</b> queda así después de responder.</li><li><b>En revisión interna:</b> el equipo sigue investigando.</li><li><b>Resuelto o cerrado:</b> finalizás la atención y conservás el historial.</li></ul><p className="sub">Si el cliente vuelve a escribir, el caso se reabre.</p>
        <ActionForm
          key={`${c.status}/${c.priority}`}
          action={adminChatStateAction}
          className="adm-state-form"
        >
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input
            type="hidden"
            name="revision"
            value={c.updatedAt.toISOString()}
          />
          <label className="field">
            Estado
            <select name="status" defaultValue={c.status}>
              {Object.entries(ADMIN_CASE_STATUS).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Prioridad
            <select name="priority" defaultValue={c.priority}>
              <option value="HIGH">Alta</option>
              <option value="NORMAL">Normal</option>
              <option value="LOW">Baja</option>
            </select>
          </label>
          <div className="adm-form-actions"><Submit>Guardar estado y prioridad</Submit></div>
        </ActionForm>
        </section></div> : <p className="adm-hint">Tu rol permite consultar el caso. Solo el equipo de soporte puede responder o cambiar su estado.</p>}</>}]} />
      </div>
    </>
  );
}
