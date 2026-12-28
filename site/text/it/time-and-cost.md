---
title: Tempo e costi
lead: Due limiti che puoi impostare: minuti al giorno per ogni profilo e dollari al mese per il modello linguistico.
bolle: Quando il tempo è finito, uno di noi dà la buonanotte e andiamo tutti a dormire.
hugo: Ogni chiamata è nel mio elenco. Con il suo prezzo. In dollari.
---

## Il limite giornaliero {#daily-limit}
say: Trenta minuti al giorno, se non imposti altro: da 10 a 120, oppure nessun limite.
words: tempo schermo minuti ora quanto giocare prolungare più oggi dormire fine fermare giorno durata

Ogni profilo comincia con 30 minuti al giorno. Nell’area genitori, sotto {children.title}, {children.time}, scegli tra 10 e 120 minuti o {time.none}. Una modifica vale subito. Un pulsante lì accanto aggiunge 15 minuti per oggi, anche più volte.

Tre minuti prima della fine i personaggi cominciano a chiudere, e non parte più nessun gioco. Poi uno di loro dà la buonanotte, e la stanza dorme fino a domani. Sullo schermo non c’è un conto alla rovescia.

![La stanza che dorme: tutti i personaggi hanno gli occhi chiusi, e una riga dice che dormono tutti.](night)

Un messaggio inviato entro due minuti dalla fine riceve ancora una risposta, nel caso fosse importante.

## Perché dormono tutti {#asleep}
say: È finito il tempo della giornata, oppure il budget. La frase nella stanza dice quale dei due.
words: dormire notte funziona risponde bloccato svegliare perché chiuso stanco addormentati

| Che cosa dice la stanza | Motivo | Che cosa la sveglia |
| --- | --- | --- |
| {room.night} | Il limite giornaliero è raggiunto. | Il giorno dopo, o altri minuti da parte tua. |
| {room.pause} | Il budget è raggiunto. | Il periodo successivo, o un budget più alto. |
| {room.asleep} | Dieci minuti senza messaggi. | Un tocco nella stanza. |
| {room.resting} | Il modello linguistico non ha risposto tre volte di fila. | Il messaggio successivo. L’area genitori dice che cosa non va. |

## Quanto costa una visita {#price}
say: Circa due centesimi di dollaro con un modello piccolo. Con uno medio sono da 30 a 40.
words: prezzo soldi caro economico costare costa dollaro euro fattura pagare centesimo gratis token

| Modello | Una visita con 40 messaggi |
| --- | --- |
| Classe piccola, per esempio Claude Haiku | circa 2 centesimi di dollaro |
| Classe media, per esempio Claude Sonnet | da 30 a 40 centesimi di dollaro |
| Ollama sul tuo hardware | la tua corrente |

*Ai prezzi di dicembre 2026.*

Plauderkiste in sé non costa nulla. Paghi il fornitore del modello, su un tuo account.

## Il riepilogo dei costi {#overview}
say: Che cosa si è speso dall’inizio del mese, per quale profilo, per che cosa, e dove si va a finire.
words: consumo uso statistiche mese periodo dettaglio previsione stima spese costi

![Il riepilogo dei costi: l’importo dall’inizio del periodo, una previsione, il budget e una tabella per bambino, per compito e per modello.](cost)

{cost.title}, nell’area genitori, divide l’importo per bambino, per compito e per modello. Un periodo comincia il primo del mese o il giorno che scegli tu. Le cifre sono una stima in base a un listino che arriva con la versione. Per un modello senza prezzo puoi inserirne uno. Quello che conta è la fattura del fornitore.

## Impostare un budget {#budget}
say: Tu dici un importo. All’80 % ti avviso, e se vuoi, a 100 la stanza riposa.
words: limite massimo tetto fermare spendere avviso controllo budget

{cost.setBudget} chiede un importo per periodo. Dall’80 % in poi il riepilogo mostra un avviso. Con la casella spuntata, i personaggi riposano quando l’importo è raggiunto, per tutti i profili, fino al periodo successivo.

L’arresto può sbagliare di qualche centesimo, perché il controllo avviene dopo ogni chiamata. Imposta un limite di spesa anche presso il fornitore. Quello vale anche se qui qualcosa va storto.
