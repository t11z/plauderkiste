---
title: Tiempo y costos
lead: Dos límites que puedes poner: minutos al día en cada perfil y dólares al mes para el modelo de lenguaje.
bolle: Cuando se acaba el tiempo, uno de nosotros da las buenas noches y todos nos dormimos.
hugo: Cada llamada está en mi lista. Con su precio. En dólares.
---

## El límite diario {#daily-limit}
say: Treinta minutos al día, si no pones otra cosa: de 10 a 120, o sin límite.
words: tiempo pantalla minutos hora cuánto jugar prolongar más hoy dormir final parar día duración

Cada perfil empieza con 30 minutos al día. En la zona de padres, en {children.title}, {children.time}, eliges entre 10 y 120 minutos o {time.none}. Un cambio vale enseguida. Un botón añade allí 15 minutos para hoy, más de una vez si quieres.

Tres minutos antes del final, los personajes empiezan a despedirse, y ya no comienza ningún juego. Luego uno de ellos da las buenas noches, y la sala duerme hasta mañana. En la pantalla no hay cuenta atrás.

![La sala dormida: todos los personajes tienen los ojos cerrados, y una línea dice que todos duermen.](night)

Un mensaje enviado en los dos minutos después del final todavía recibe respuesta, por si era importante.

## Por qué todos duermen {#asleep}
say: Se acabó el tiempo del día, o se acabó el presupuesto. La frase en la sala dice cuál.
words: dormir noche funciona responde contesta bloqueado despertar por qué cerrado cansado dormidos

| Qué dice la sala | Motivo | Qué la despierta |
| --- | --- | --- |
| {room.night} | Se alcanzó el límite diario. | El día siguiente, o más minutos que tú añadas. |
| {room.pause} | Se alcanzó el presupuesto. | El periodo siguiente, o un presupuesto más alto. |
| {room.asleep} | Diez minutos sin mensajes. | Un toque en la sala. |
| {room.resting} | El modelo de lenguaje no respondió tres veces seguidas. | El siguiente mensaje. La zona de padres dice qué pasa. |

## Cuánto cuesta una visita {#price}
say: Unos dos centavos de dólar con un modelo pequeño. Con uno mediano son de 30 a 40.
words: precio dinero caro barato costar cuesta dólar euro factura pagar centavo gratis tokens

| Modelo | Una visita con 40 mensajes |
| --- | --- |
| Clase pequeña, por ejemplo Claude Haiku | unos 2 centavos de dólar |
| Clase mediana, por ejemplo Claude Sonnet | de 30 a 40 centavos de dólar |
| Ollama en tu propio equipo | tu electricidad |

*Con precios de diciembre de 2026.*

Plauderkiste no cuesta nada. Le pagas al proveedor del modelo, en una cuenta tuya.

## El resumen de costos {#overview}
say: Lo gastado desde el inicio del mes, en qué perfil, para qué y hacia dónde va.
words: consumo estadísticas mes periodo desglose previsión estimación gastos costos

![El resumen de costos: el importe desde el inicio del periodo, una previsión, el presupuesto y una tabla por niño, por tarea y por modelo.](cost)

{cost.title}, en la zona de padres, reparte el importe por niño, por tarea y por modelo. Un periodo empieza el primero del mes o el día que elijas. Las cifras son una estimación a partir de una lista de precios que viene con la versión. Para un modelo sin precio puedes ingresar uno. Lo que cuenta es la factura del proveedor.

## Poner un presupuesto {#budget}
say: Tú dices un importe. Al 80 % aviso, y si quieres, la sala descansa al llegar a 100.
words: límite máximo tope parar gastar advertencia control presupuesto

{cost.setBudget} pide un importe por periodo. A partir del 80 %, el resumen muestra una advertencia. Con la casilla marcada, los personajes descansan al alcanzar el importe, para todos los perfiles, hasta el periodo siguiente.

La parada puede desviarse unos centavos, porque se comprueba después de cada llamada. Pon también un límite de gasto con el proveedor. Ese vale aunque aquí algo salga mal.
