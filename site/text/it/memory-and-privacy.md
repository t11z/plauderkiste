---
title: Memoria e privacy
lead: Che cosa ricordano i personaggi, che cosa conserva il tuo server e per quanto tempo, e che cosa esce di casa.
knurr: Quello che si dice su questa nave resta su questa nave. A meno che tu non abbia ingaggiato una nuvola.
lotte: Che cosa disse il backup al pulsante “Rimuovi”? Io sono ancora qui!
---

## Che cosa ricordano i personaggi {#memory}
say: Le ultime tre visite, fino a quaranta fatti e quello che deve ancora succedere. La partita, per esempio.
words: ricordare dimenticare sapere fatti cane animale nome amico precedente memoria

Dopo ogni visita il modello linguistico la riassume. I personaggi conoscono le ultime tre visite, fino a 40 brevi fatti (“ha un coniglio”) e fino a otto cose ancora aperte (“la partita è sabato”). Condividono quello che sanno, quindi non serve raccontare tutto due volte. Fratelli e sorelle hanno memorie separate.

Cognomi, indirizzi e numeri di telefono non vanno ricordati. I numeri di telefono li filtra il programma. Per il resto c’è un’istruzione al modello e nessuna garanzia. Una preoccupazione si conserva per 14 giorni come accenno senza dettagli, perché nessuno ne parli in modo maldestro.

## Azzerare la memoria {#reset}
say: Un pulsante, e non sappiamo più nulla delle visite passate. Le stelle e le cose restano.
words: dimenticare cancellare svuotare eliminare memoria ricominciare zero annullare azzerare

{children.resetMemory} sta accanto a ogni profilo. Non si può annullare. Le stelle, le cose del negozio e i progressi alla tastiera restano. La memoria la puoi azzerare e non leggere: quello che è stato raccontato ai personaggi non ti viene mostrato.

## Il testo delle conversazioni {#wording}
say: Trenta giorni. Puoi scegliere da zero a novanta.
words: cronologia trascrizione registro leggere messaggi chat conservare conservazione spiare vedere scritto scrive testo

La stanza conserva quello che è stato scritto perché lo si possa rileggere. Dopo 30 giorni viene cancellato. Sotto {retention.title} puoi scegliere fino a 90 giorni, oppure {retention.visit}.

L’area genitori non mostra le conversazioni. Nulla però lo impedisce del tutto: chi apre il profilo su un dispositivo abbinato può leggere lì la cronologia.

## Che cosa viene salvato, e per quanto {#stored}
say: Dipende: il testo trenta giorni, le segnalazioni novanta, gli argomenti un anno, le stelle finché c’è il profilo.
words: dati database gdpr conservazione archiviazione salvare giorni mesi protezione

| Che cosa | Per quanto |
| --- | --- |
| Il testo delle conversazioni | 30 giorni, oppure da 0 a 90 a tua scelta |
| Le segnalazioni di preoccupazioni | 90 giorni |
| Gli argomenti delle visite | 12 mesi |
| Quanto è costato il modello | 13 mesi |
| Che cosa hanno modificato i genitori | 12 mesi |
| La memoria dei personaggi | finché non la azzeri |
| I progressi alla tastiera, le stelle, le cose del negozio | finché non rimuovi il profilo |

Tutto sta in un solo database sul tuo server. Non è cifrato, a parte le chiavi dei fornitori. L’elenco completo è nella [specifica](docs/SPECIFICATION.md#16-data-and-privacy).

## Che cosa esce di casa {#leaving-home}
say: Con un modello nel cloud: quello che si scrive nella stanza. Con Ollama: niente.
words: cloud fornitore server internet inviare telemetria tracciamento terzi usa condividere caricare offline google openai anthropic dati vanno

Con Anthropic, OpenAI o Google ogni messaggio va a quel fornitore, insieme al soprannome, alle ultime righe e alla memoria. Che cosa ne succede lì dipende dalle [condizioni del fornitore](setting-up#language-model). Con Ollama resta sul tuo hardware.

Oltre a questo c’è solo la [notifica](worries#switches), se ne hai impostata una. Il programma non invia dati di utilizzo e non cerca aggiornamenti. Caratteri, immagini e suoni vengono dal tuo server.

## Rimuovere un profilo {#deleting}
say: Tutto quello che riguarda quel profilo sparisce dal database. I tuoi backup ce l’hanno ancora.
words: eliminare cancellare account oblio backup definitivamente rimuovere diritto profilo

{app.remove}, accanto al profilo, elimina tutto quello che gli appartiene. Una riga resta per dodici mesi nell’elenco di ciò che hanno modificato i genitori, con il soprannome e la data. I backup fatti prima conservano i dati finché non li elimini.
