// Textos legales del sitio. Conviene que los revise un abogado antes de lanzar con publicidad.
// El nombre de la marca y los datos del titular salen de src/lib/brand.ts.
import { BRAND } from "@/lib/brand";

export type LegalDoc = { updated?: string; title: string; short: string; intro: string; sections: [string, string][] };
const N = BRAND.name;
const TITULAR = `${BRAND.owner}, CUIT ${BRAND.cuit}, ${BRAND.country}`;
const CONTACTO = "el formulario de Contacto del sitio (/contacto)";

export const LEGAL: Record<string, LegalDoc> = {
  terminos: {
    title: "Términos y condiciones",
    short: "Términos",
    intro: `Las reglas para usar ${N}, escritas para que se entiendan. Al crear una cuenta las aceptás.`,
    sections: [
      ["Quién presta el servicio", `${N} es un servicio de organización de finanzas personales de titularidad de ${TITULAR}. La atención es exclusivamente en línea: no hay oficinas abiertas al público. Para cualquier consulta o reclamo usá ${CONTACTO}, que te da un número de trámite.`],
      ["Qué hace y qué no hace " + N, `${N} te ayuda a registrar, ordenar y proyectar tu información financiera. No es un banco ni una billetera: no mueve dinero, no recibe depósitos y no da crédito. Tampoco se conecta con tus cuentas bancarias ni te pide sus claves.`],
      ["Registros, sugerencias y automatizaciones", "Los favoritos, las reglas de categoría y las coincidencias de extractos ayudan a completar o revisar datos; vos confirmás antes de guardar. Las reglas no corrigen movimientos anteriores. Una compra dividida se registra en partes cuya suma coincide con el total, y cada parte puede corregirse o eliminarse por separado. Importar un archivo crea registros internos, no operaciones bancarias. Los archivos se procesan para extraer movimientos; las coincidencias orientativas requieren revisión y no se fusionan automáticamente."],
      ["Presupuestos y costos orientativos", "Un límite presupuestario no es dinero gastado ni reservado. La opción de traslado copia límites y suma el margen positivo revisado a un mes siguiente sin límites; no se repite sola ni se recalcula si corregís el mes anterior. El equivalente anual de servicios supone importes y frecuencias actuales durante un año: no es un calendario de cobros, no contempla aumentos o fechas de fin y no cancela contratos con terceros."],
      ["No es asesoramiento financiero", `La información, los cálculos, las proyecciones y las calculadoras de ${N} son estimaciones basadas en los datos que cargás y tienen fin informativo y educativo. No constituyen asesoramiento financiero, impositivo, legal ni de inversión, ni una recomendación para comprar o vender ningún activo. Antes de tomar decisiones importantes consultá con un profesional matriculado.`],
      ["Tu cuenta", "Tenés que ser mayor de 18 años. Sos responsable de la información que cargás y de mantener segura tu contraseña. Te recomendamos activar la verificación en dos pasos. Podés descargar tus datos y solicitar la eliminación desde Configuración → Seguridad. Antes de eliminar una cuenta con Pro pago activo, tenés que cancelar la suscripción para detener los cobros."],
      ["Referidos y espacio compartido", "Los premios por invitar se acreditan cuando la persona invitada confirma su correo, termina la bienvenida y registra su primer movimiento. Cada cuenta invitada genera un premio; quien invita puede recibir hasta 12 premios. Los días ganados se conservan sin modificar una suscripción paga o programada y se aplican cuando no quedan renovaciones ni cobertura paga vigentes. Compartir y editar con invitados requiere Pro; al volver a Gratis se conservan los datos y los invitados mantienen acceso de lectura."],
      ["Planes y pagos", `El plan Gratis no tiene costo ni vencimiento. El plan Pro se cobra por mes o por año, a través de Mercado Pago, en pesos argentinos, al precio informado antes de pagar, con impuestos incluidos cuando corresponda. La suscripción se renueva sola hasta que la des de baja. Si cambia el precio, te avisamos con al menos 30 días de anticipación y podés darte de baja antes de que se aplique.`],
      ["Prueba y activación de Pro", "La prueba gratis dura 14 días, se puede activar una sola vez y no pide tarjeta. Al terminar vuelve a Gratis si no contrataste una suscripción. Si autorizás una suscripción durante la prueba, el inicio de los cobros se programa para cuando termine. El acceso pago se habilita por los períodos confirmados como pagados por Mercado Pago; volver del sitio de pago no acredita por sí solo un pago."],
      ["Funciones en beta", "Algunas funciones están marcadas como Beta: ya se pueden usar, pero todavía las estamos mejorando y pueden cambiar. Te pedimos que revises sus resultados."],
      ["Baja, arrepentimiento y reembolsos", "Podés dar de baja Pro desde Configuración → Plan o solicitarlo desde Contacto → Planes y pagos. La baja detiene las renovaciones y mantiene el acceso hasta que termine el período ya pagado. Tenés 10 días corridos desde la contratación para arrepentirte y recibir la devolución total (artículo 34 de la Ley 24.240, artículo 1110 del Código Civil y Comercial y Disposición 954/2025, con la verificación razonable de identidad y seguridad contemplada por la Disposición 3/2026). El detalle está en la Política de reembolsos."],
      ["Uso aceptable", `No podés usar ${N} para actividades ilegales, intentar acceder a cuentas de otras personas, copiar el servicio de forma automatizada ni afectar su funcionamiento. Si eso pasa, podemos suspender la cuenta.`],
      ["Propiedad intelectual", `La marca, el diseño y el software de ${N} pertenecen a su titular. Tus datos son tuyos: podés descargarlos o borrarlos cuando quieras.`],
      ["Responsabilidad", "Hacemos lo posible para que el servicio funcione sin interrupciones y con información correcta, y ofrecemos herramientas para que descargues una copia de tus datos. No respondemos por decisiones tomadas en base a las proyecciones, por datos cargados con errores ni por cortes de proveedores externos, en la medida en que lo permita la ley."],
      ["Cambios en estos términos", "Si los cambiamos de forma importante, te avisamos con anticipación dentro de la app. Si no estás de acuerdo, podés dar de baja tu cuenta."],
      ["Ley aplicable y reclamos", `Rigen las leyes de la ${BRAND.country}. Si tenés un problema, escribinos primero desde ${CONTACTO} eligiendo el área Reclamos. También podés hacer tu reclamo ante Defensa del Consumidor, en la Ventanilla Única Federal. Para cualquier conflicto son competentes los tribunales que correspondan según la Ley 24.240.`],
    ],
  },
  privacidad: {
    updated: "14/12/2026",
    title: "Política de privacidad",
    short: "Privacidad",
    intro: "Qué datos guardamos, para qué, y cómo los cuidamos. La versión corta: tus datos son tuyos, no los vendemos y nunca te pedimos la clave del banco.",
    sections: [
      ["Responsable de los datos", `El responsable de los datos es el titular de ${N}, identificado en los Términos y condiciones (/terminos). Para ejercer tus derechos usá ${CONTACTO} con el área Privacidad y datos.`],
      ["Qué datos guardamos", "Tu nombre, tu correo, la información financiera que cargás (cuentas, movimientos, deudas, objetivos) y datos técnicos básicos de uso, como el dispositivo, la dirección IP y la fecha de ingreso."],
      ["Preferencias y revisión de archivos", "Guardamos en tu espacio los favoritos, las reglas de categoría y el detalle del último traslado de presupuesto que confirmes para ofrecer esas herramientas. Las personas autorizadas de tu espacio pueden verlas según sus permisos. Los archivos de importación se procesan en nuestros servidores para mostrar una revisión y extraer los registros que confirmes; no se agregan nuevos proveedores externos de IA o conexión bancaria para estas funciones. Las preferencias se incluyen en la exportación del espacio y se eliminan junto con él. Los consejos que pospongas guardan identificadores y vencimientos durante siete días en tu navegador, sin guardar allí el texto de tus finanzas por esta función."],
      ["Qué no guardamos", `Nunca te pedimos ni guardamos contraseñas de bancos, billeteras o tarjetas, ni números completos de tarjeta. Tu contraseña de ${N} se guarda como un hash que no se puede revertir. Los pagos los procesa Mercado Pago: nosotros no vemos los datos de tu tarjeta.`],
      ["Para qué los usamos", "Para que la aplicación funcione, calcular tus saldos y proyecciones, enviarte las comunicaciones de cuenta y pagos, mostrarte los avisos de la app o las notificaciones de dispositivo que actives, responder tus consultas, prevenir fraudes y mejorar el servicio. No vendemos ni alquilamos tus datos y no los usamos para publicidad de terceros."],
      ["Comunicaciones por correo", "Usamos el correo para bienvenida, confirmación de cuenta, recuperación y seguridad del acceso, pagos, avisos sobre el vencimiento del acceso gratuito y respuestas a consultas. Los consejos de inicio y novedades son opcionales: se habilitan solo con las preferencias vigentes que confirmes expresamente en Configuración; las elecciones anteriores no activan los nuevos envíos. Los consejos de inicio se basan en que la configuración esté pendiente o no haya movimientos registrados, sin leer sus conceptos o importes para redactar el correo. Cada ayuda se envía una sola vez y el conjunto de correos opcionales se limita a uno por semana, de lunes a viernes de 9 a 17 h (Argentina), sujeto a la tarea periódica y al proveedor. Las novedades se programan por el equipo. No se activan ofertas, inactividad ni recuperación de compras. Podés retirar ese consentimiento desde la app o el enlace de baja de cada correo opcional. Para orientar la ayuda usamos el estado de configuración y contratación, sin incluir saldos ni movimientos en estos mensajes. No enviamos resúmenes de tus finanzas por correo."],
      ["Origen de registros con permiso", "Con tu aceptación opcional podemos relacionar una campaña propia con el registro y estados generales de uso y contratación para medir su resultado. No incorporamos contenidos financieros a esa medición ni los enviamos a plataformas publicitarias. Podés rechazarla, desactivarla desde Cookies y ejercer tus derechos por Contacto; no afecta el servicio ni autoriza mensajes comerciales."],
      ["Proveedores y espacios compartidos", "Usamos Vercel para alojar la app, Railway para la base de datos, Resend para enviar correos, Mercado Pago para procesar pagos y Google si elegís ese inicio de sesión. Cada proveedor recibe los datos necesarios para esa función. Algunos pueden procesarlos fuera de Argentina. Si invitás a alguien a tu espacio, esa persona accede a su información según el permiso que le asignes. También podemos entregar información cuando lo exija una autoridad competente."],
      ["Cómo los protegemos", "Conexión cifrada (HTTPS), contraseñas guardadas como hashes, secretos de verificación en dos pasos cifrados, verificación en dos pasos opcional, permisos por rol y registro de acciones del equipo. Desde Configuración podés descargar una copia de tus datos."],
      ["Tus derechos", "Podés acceder, corregir, actualizar o eliminar tus datos cuando quieras, en forma gratuita, de acuerdo con la Ley 25.326 de Protección de los Datos Personales. Desde Configuración podés descargar todos tus datos o borrar tu cuenta. La Agencia de Acceso a la Información Pública, órgano de control de la Ley 25.326, atiende las denuncias y reclamos por incumplimientos."],
      ["Chat Guafra", "Guafra es un asistente automático con respuestas preparadas, sin un proveedor externo de inteligencia artificial. Las conversaciones se guardan para continuar la atención y pueden ser leídas por el equipo autorizado. Las conversaciones automáticas sin derivación se eliminan después de 30 días de inactividad. Si pedís atención humana, conservamos el historial del caso para resolverlo. No envíes contraseñas, códigos ni datos completos de tarjeta."],
      ["Consultas y asistencia", "Guardamos los mensajes necesarios para atender tu consulta. Podés continuarla dentro de la app o mediante un enlace privado enviado a tu correo, que no debés compartir. Las notas internas del equipo no se publican ni se envían al cliente. La guía automática utiliza respuestas preparadas y permite contactar a una persona; no toma decisiones de cobro ni solicita claves o códigos."],
      ["Cuánto tiempo los guardamos", "Mientras tu cuenta esté activa. Si la eliminás, borramos tus datos en hasta 30 días, salvo lo que la ley nos obligue a conservar (por ejemplo, comprobantes de pago)."],
      ["Cookies", "Usamos cookies de sesión y seguridad, y otras para continuar una compra, aceptar invitaciones o reconocer referidos. El detalle está en la Política de cookies."],
      ["Cambios", "Si cambiamos esta política de forma importante, te avisamos antes de que entre en vigencia."],
    ],
  },
  reembolsos: {
    title: "Política de reembolsos",
    short: "Reembolsos",
    intro: "Cuándo te devolvemos la plata y cómo pedirlo. Sin letra chica.",
    sections: [
      ["Arrepentimiento: 10 días, devolución total", "Si contrataste Pro, tenés 10 días corridos desde la contratación para arrepentirte, sin dar motivos y sin costo. Te devolvemos el 100% de lo que pagaste, por el mismo medio de pago."],
      ["Cómo pedirlo", `Usá el botón de arrepentimiento del pie del sitio o ${CONTACTO} con el área Arrepentimiento, desde el correo de tu cuenta. Te damos un número de trámite en el momento, que sirve como constancia.`],
      ["Cuándo llega", "Hacemos la devolución dentro de los 10 días hábiles de tu pedido. El tiempo en que la ves reflejada depende de Mercado Pago y de tu banco o tarjeta (en tarjetas de crédito puede aparecer en el próximo resumen)."],
      ["Después de los 10 días", "Podés dar de baja Pro cuando quieras: no se te vuelve a cobrar y seguís con Pro hasta el final del período que ya pagaste. No devolvemos períodos parciales ya iniciados, salvo que lo exija la ley."],
      ["Cancelar y pedir una devolución son gestiones distintas", "Cancelar Pro detiene las renovaciones y conserva el acceso ya pagado. Para pedir una devolución, usá Arrepentimiento o Planes y pagos. El número de trámite confirma que recibimos tu solicitud; la devolución se confirma cuando se procesa en Mercado Pago."],
      ["Cobros por error", "Si se te cobró dos veces o algo que no contrataste, escribinos con el área Planes y pagos: lo revisamos y, si corresponde, te devolvemos el total."],
      ["Si no quedás conforme", "Podés dejar un reclamo con el área Reclamos o acudir a Defensa del Consumidor, en la Ventanilla Única Federal."],
    ],
  },
  cookies: {
    updated: "14/12/2026",
    title: "Política de cookies",
    short: "Cookies",
    intro: "Qué guardamos en tu navegador para la sesión, la seguridad, las preferencias y las invitaciones. Sin cookies publicitarias.",
    sections: [
      ["Consejos pospuestos", "Si elegís posponer un consejo informativo, usamos almacenamiento local del navegador con la clave guafra:consejos y el identificador del espacio. Guarda identificadores de consejos y vencimientos de siete días, no sus textos financieros. Podés volver a mostrarlos desde Alertas y consejos o borrar ese almacenamiento en tu navegador. No se usa para publicidad ni oculta avisos críticos."],
      ["Qué es una cookie", "Es un archivo chico que el sitio guarda en tu navegador para recordar algo, por ejemplo que ya iniciaste sesión."],
      ["Sesión y seguridad", "somosguafra_session mantiene tu sesión: dura 12 horas, o hasta 30 días si elegís recordarla. somosguafra_in dura lo mismo y solo indica que hay una sesión para adaptar los botones del sitio. somosguafra_admin es exclusiva del equipo y dura 8 horas. somosguafra_g protege el inicio de sesión con Google y vence a los 10 minutos."],
      ["Compras, invitaciones y referidos", "somosguafra_after recuerda durante 30 minutos el destino elegido antes de ingresar o registrarte. somosguafra_purchase conserva durante 30 minutos una intención de contratación firmada con el ciclo y el importe mostrado, para continuar después del acceso sin cambiar el precio silenciosamente. somosguafra_invite conserva durante 1 hora una invitación a un espacio. Si llegás con un enlace de referido, somosguafra_ref guarda su código hasta 30 días para reconocer la invitación al crear tu cuenta; se elimina cuando se utiliza. Estas cookies no se usan para publicidad entre sitios."],
      ["Chat de asistencia", "somosguafra_chat es una cookie técnica, HttpOnly, que identifica las conversaciones de un visitante durante hasta 30 días. Solo se crea al abrir Guafra, no se usa para publicidad. Al borrarla perdés el acceso local a conversaciones de visitante; los casos derivados pueden abrirse desde su enlace privado por correo. Los casos de una cuenta requieren iniciar sesión."],
      ["Continuar desde una herramienta", "somosguafra_feature recuerda durante hasta una hora la función elegida al tocar el botón para continuar en tu cuenta. Es una cookie técnica, HttpOnly: no guarda cálculos, importes ni datos financieros y se consume al completar el ingreso o la bienvenida."],
      ["Preferencias del dispositivo", "Guardamos el tema claro u oscuro, el tamaño de letra y los pasos omitidos de la guía inicial en el almacenamiento local del navegador. Omitir un paso no modifica datos ni proyecciones. Se conservan hasta que los cambies o borres los datos del sitio. También recordamos qué guías paso a paso ya se mostraron, con claves guafra:guia y sin datos financieros; podés reabrirlas desde cada pantalla. Esta preferencia dura hasta que borres el almacenamiento local y puede variar entre dispositivos. Son distintos de las cookies de sesión."],
      ["Medición opcional de campañas", "Si llegás desde un enlace de campaña, podés permitir la medición propia de su recorrido. Solo después de aceptar se crea somosguafra_attribution (HttpOnly, hasta 30 días), con un identificador aleatorio y la campaña. Relacionamos ese origen con un registro nuevo, primera acción, prueba, retorno y existencia de un cobro aprobado, sin copiar importes ni conceptos financieros. No se envía a Meta, Google Ads ni terceros publicitarios. somosguafra_measurement recuerda tu elección hasta 30 días. Podés desactivarla desde esta página: se elimina la cookie de atribución y cesa la atribución futura en ese navegador; esto no borra registros ya incorporados. Podés solicitar acceso o eliminación por Contacto. No habilita correos comerciales."],
      ["Las que no usamos", "No usamos cookies de publicidad, de redes sociales ni de seguimiento entre sitios. No vendemos información de navegación."],
      ["Medición de visitas", "En las páginas públicas del sitio (no dentro de la app) contamos visitas de forma agregada con Vercel Web Analytics, que no usa cookies ni guarda datos que te identifiquen. Sirve para saber qué páginas se leen más."],
      ["Cómo borrarlas", "Podés borrar las cookies desde la configuración de tu navegador. Si borrás la de sesión, vas a tener que ingresar de nuevo."],
    ],
  },
  arrepentimiento: {
    title: "Botón de arrepentimiento",
    short: "Arrepentimiento",
    intro: "Si contrataste Pro y te arrepentiste, podés pedir la cancelación y la devolución desde acá.",
    sections: [
      ["Qué es", "Tenés 10 días corridos desde la contratación para arrepentirte, sin dar motivos y sin costo. Te devolvemos el total (artículo 34 de la Ley 24.240, artículo 1110 del Código Civil y Comercial y Disposición 954/2025, con la verificación razonable de identidad y seguridad contemplada por la Disposición 3/2026)."],
      ["Cómo pedirlo", "Tocá el botón de abajo y completá el formulario con el correo de tu cuenta. Te damos un número de trámite en el momento y te lo mandamos por correo."],
      ["Qué pasa después", "Cancelamos Pro y hacemos la devolución dentro de los 10 días hábiles por el mismo medio de pago. Tus datos quedan como estaban, en el plan Gratis."],
      ["Dar de baja", "Más allá del arrepentimiento, podés dar de baja Pro cuando quieras, sin trámites extra."],
    ],
  },
};
