---
title: Preocupaciones
lead: Qué pasa cuando se escribe sobre algo que pesa, de qué te enteras y qué no puede hacer la sala.
mimi: Nunca prometemos a un niño guardar un secreto frente a sus padres.
theo: Primero consolamos. Luego decimos, una vez, quién podría ayudar.
---

## Qué pasa en la sala {#in-the-room}
say: Primero consolamos. Luego alguien dice, una vez, que es bueno contárselo a una persona adulta.
words: triste miedo acoso bullying violencia autolesión desconocido peligro emergencia ayuda tarjeta grave consuelo suicidio suicida pegar daño deprimido pena

Los personajes se ponen de su parte, consuelan y después animan, una vez, a hablar con alguien de confianza. No repiten el consejo, salvo que se vuelva sobre el tema.

Con una preocupación seria aparece una tarjeta sobre sus cabezas y se queda hasta el final de la visita. Nombra la línea de ayuda para niños de tu país. La violencia, las autolesiones y el contacto por parte de desconocidos siempre cuentan como serios.

![La sala con la tarjeta de ayuda: dice que nadie tiene que cargar con esto a solas y da el número de una línea de ayuda para niños.](help-card)

## De qué te enteras {#notes}
say: El día y el tema. Si es algo serio, también una frase y un consejo para hablarlo en casa.
words: notificación alerta mensaje padres informar avisar informe tema consejo casa familia maltrato aviso

| Preocupación | Qué dice el aviso en el informe |
| --- | --- |
| {notes.level.mild} | Fecha y tema. |
| {notes.level.serious} | Fecha, tema, una frase con otras palabras que las originales y un consejo para la conversación. |
| {notes.level.serious}, sobre la casa | Fecha y tema. Sin frase, y sin temas en esa visita. |

![Avisos sobre preocupaciones en el informe, cada uno con fecha y tema, uno con una frase y un consejo.](notes)

Un aviso sobre la casa no lleva frase por una razón: si un niño tiene miedo de alguien en casa, puede que sea justo esa persona quien lo lea. Los personajes nombran entonces a personas de confianza fuera de la familia.

Los avisos se conservan 90 días. Los consejos son generales, y nadie con formación en psicología infantil los ha revisado.

## Tres interruptores para más {#switches}
say: Mostrar el texto, leer cada mensaje dos veces o llamar a una dirección. Los tres empiezan apagados.
words: webhook ntfy push correo sms notificar teléfono segunda revisión texto cita original escribió ajustes

Están en la zona de padres, en {worries.title}.

| Interruptor | Qué hace |
| --- | --- |
| {worries.verbatimTitle} | Un aviso serio muestra también lo que se escribió, mientras el mensaje siga guardado. Nunca vale para los avisos sobre la casa, y al activarlo queda registrado con tu nombre. |
| {worries.checkTitle} | El modelo lee cada mensaje una segunda vez, solo en busca de preocupaciones. Es una llamada más por mensaje. En la única medición hasta ahora no encontró nada que la primera lectura hubiera pasado por alto. |
| {worries.hookTitle} | Un aviso serio llama a una dirección, por ejemplo tu propio [servicio de notificaciones](docs/OPERATIONS.md#10-notifications). Recibe una frase fija, sin nombre ni tema. Sin esto, te enteras de un aviso al abrir la zona de padres. |

## Las líneas de ayuda {#helplines}
say: Para dieciséis países tenemos un número comprobado. Elige el tuyo en la zona de padres.
words: teléfono número llamar país emergencia

{helplines}

Cada entrada se comprobó en el sitio de la organización o autoridad en diciembre de 2026. En Brasil y Turquía es una línea general del Estado que también atiende a niños. Si tu país no está o no elegiste ninguno, la tarjeta solo remite a personas adultas de confianza.

## Qué no puede hacer la sala {#limits}
say: Podemos pasar por alto una preocupación, y ver una donde no la hay. No te sustituimos.
words: fallar perder falso falsa alarma fiable confiar terapia sustituir responsabilidad seguro límite

Un modelo de lenguaje decide si un mensaje suena a preocupación. Pasará por alto algunas y avisará de otras que no lo son. Que no haya avisos significa que no se notó nada, y solo eso.

Qué significa cada nivel y cómo debe juzgar el modelo está en la [especificación](docs/SPECIFICATION.md#10-protecting-the-child). Qué más pueden leer los padres está en [el texto de las conversaciones](memory-and-privacy#wording).
