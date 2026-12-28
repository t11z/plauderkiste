---
title: Preoccupazioni
lead: Che cosa succede quando si scrive di qualcosa che pesa, che cosa vieni a sapere e che cosa la stanza non può fare.
mimi: Non promettiamo mai a un bambino di tenerti nascosto un segreto.
theo: Prima consoliamo. Poi diciamo, una volta, chi potrebbe aiutare.
---

## Che cosa succede nella stanza {#in-the-room}
say: Prima consoliamo. Poi uno di noi dice, una volta, che è bene parlarne con un adulto.
words: triste paura bullismo violenza autolesionismo sconosciuto pericolo emergenza aiuto scheda grave conforto suicidio suicida picchiare male depresso tristezza

I personaggi si mettono dalla parte di chi scrive, consolano e poi incoraggiano, una volta, a parlare con qualcuno di cui ci si fida. Non ripetono il consiglio, a meno che non si torni sull’argomento.

Con una preoccupazione seria compare una scheda sopra le loro teste e resta fino alla fine della visita. Riporta la linea di ascolto per bambini del tuo paese. Violenza, autolesionismo e contatti da parte di sconosciuti contano sempre come seri.

![La stanza con la scheda di aiuto: dice che nessuno deve affrontarlo senza aiuto e riporta il numero di una linea di ascolto per bambini.](help-card)

## Che cosa vieni a sapere {#notes}
say: Il giorno e l’argomento. Se è serio, anche una frase e un consiglio per parlarne a casa.
words: notifica avviso allarme messaggio genitori informare avvisare resoconto argomento consiglio casa famiglia maltrattamento segnalazione

| Preoccupazione | Che cosa dice la segnalazione nel resoconto |
| --- | --- |
| {notes.level.mild} | Data e argomento. |
| {notes.level.serious} | Data, argomento, una frase con parole diverse da quelle originali e un consiglio per il colloquio. |
| {notes.level.serious}, su casa | Data e argomento. Nessuna frase, e nessun argomento per quella visita. |

![Segnalazioni di preoccupazioni nel resoconto, ognuna con data e argomento, una con una frase e un consiglio.](notes)

Una segnalazione su casa è senza frase per un motivo: se un bambino ha paura di qualcuno in casa, potrebbe essere proprio quella persona a leggerla. I personaggi nominano allora persone di fiducia fuori dalla famiglia.

Le segnalazioni si conservano per 90 giorni. I consigli sono generali, e nessuno con una formazione in psicologia infantile li ha riletti.

## Tre interruttori per avere di più {#switches}
say: Mostrare il testo, leggere ogni messaggio due volte o chiamare un indirizzo. All’inizio sono spenti tutti e tre.
words: webhook ntfy push email sms notificare telefono secondo controllo testo citazione originale scritto impostazioni

Si trovano nell’area genitori, sotto {worries.title}.

| Interruttore | Che cosa fa |
| --- | --- |
| {worries.verbatimTitle} | Una segnalazione seria mostra anche quello che è stato scritto, finché il messaggio è conservato. Non vale mai per le segnalazioni su casa, e l’attivazione viene registrata con il tuo nome. |
| {worries.checkTitle} | Il modello legge ogni messaggio una seconda volta, solo in cerca di preoccupazioni. È una chiamata in più per messaggio. Nell’unica misurazione fatta finora non ha trovato nulla che fosse sfuggito alla prima lettura. |
| {worries.hookTitle} | Una segnalazione seria chiama un indirizzo, per esempio il tuo [servizio di notifica](docs/OPERATIONS.md#10-notifications). Riceve una frase fissa, senza nome né argomento. Senza questo, scopri una segnalazione quando apri l’area genitori. |

## Le linee di ascolto {#helplines}
say: Per sedici paesi abbiamo un numero verificato. Scegli il tuo nell’area genitori.
words: telefono numero chiamare paese emergenza

{helplines}

Ogni voce è stata verificata sul sito dell’organizzazione o dell’autorità nel dicembre 2026. In Brasile e in Turchia è una linea generale dello Stato che risponde anche ai bambini. Se il tuo paese manca o non ne hai scelto uno, la scheda rimanda solo agli adulti di fiducia.

## Che cosa la stanza non può fare {#limits}
say: Può sfuggirci una preoccupazione, e possiamo vederne una dove non c’è. Non ti sostituiamo.
words: sfuggire fallire sbagliato falso allarme affidabile fidarsi terapia sostituire responsabilità sicuro limite

È un modello linguistico a decidere se un messaggio suona come una preoccupazione. Qualcuna gli sfuggirà, e ne segnalerà altre che non lo sono. Se non c’è nessuna segnalazione, vuol dire che non è stato notato nulla, e niente di più.

Che cosa significa ogni livello e come deve giudicare il modello è scritto nella [specifica](docs/SPECIFICATION.md#10-protecting-the-child). Che cos’altro possono leggere i genitori sta sotto [il testo delle conversazioni](memory-and-privacy#wording).
