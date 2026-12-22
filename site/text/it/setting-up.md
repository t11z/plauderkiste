---
title: Installazione
lead: Per chi gestisce il server. Servono una macchina con Docker, un indirizzo con HTTPS e, per conversazioni vere, un modello linguistico.
pixel: Bip. Tre parti: Docker, un indirizzo con HTTPS, un modello linguistico.
funki: Ancora nessun modello? La stanza funziona anche senza. Però allora sappiamo solo poche frasi.
---

## Provarla su una macchina {#try-it}
say: Quattro comandi, e la stanza gira sul tuo computer, senza HTTPS e senza modello.
words: installare installazione docker compose localhost provare prova rapido iniziare scaricare clonare demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

Il log mostra un codice di configurazione. Apri `http://localhost:8080` in un browser sulla stessa macchina, inserisci il codice e crea la tua passkey. Un secondo dispositivo non può entrare così: senza HTTPS i browser permettono le passkey solo su `localhost`.

## Un indirizzo per la casa {#address}
say: La famiglia apre un indirizzo con HTTPS. Le passkey sono legate al suo nome, quindi scegli prima quello.
words: dominio nome host dns https tls certificato caddy nginx proxy vpn internet pubblico url rete indirizzo

Le passkey appartengono al nome host per cui sono state create. Se cambia, ogni genitore ha bisogno di una nuova passkey e ogni dispositivo va abbinato di nuovo. Scrivi l’indirizzo in `PUBLIC_URL`, nel file `.env`, e scegli chi fornisce HTTPS:

| HTTPS da | Che cosa serve |
| --- | --- |
| Caddy, che è incluso | Un nome pubblico che punta alla macchina, e le porte 80 e 443 aperte. Avvia con `docker compose --profile caddy up -d`. |
| Il tuo reverse proxy | Puntalo su `127.0.0.1:8080`. Non deve accumulare la risposta della stanza, altrimenti i fumetti arrivano a scatti. |
| Una rete domestica senza nome pubblico | Un certificato tramite una verifica DNS, oppure l’autorità di certificazione di Caddy, il cui certificato radice va su ogni dispositivo. |

Il luogo consigliato è la rete domestica o una VPN. I passaggi per ogni strada sono nel [manuale operativo](docs/OPERATIONS.md#2-installation).

## Primi passi nell’area genitori {#first-steps}
say: Modello linguistico, linea di ascolto, profilo, dispositivo. Dopo il quarto passo si può cominciare.
words: iniziare cominciare profilo configurare impostazioni creare soprannome immagine indirizzo genere

1. {model.title}: scegli un fornitore, inserisci la chiave, scegli un modello. Quando salvi parte una chiamata di prova, e vedi quanto è durata.
2. {helpline.title}: scegli il tuo paese. Senza, la scheda per le preoccupazioni serie non riporta nessun numero.
3. {children.add}: soprannome, immagine, lingua e livello di lettura. I personaggi usano il soprannome, quindi basta il nome. Ci possono essere dodici profili.
4. {devices.pairThis}: sul dispositivo da usare per la stanza. Per un altro, scegli {devices.pairOther} e inquadra lì il codice.

![Il modulo di un profilo: soprannome, come i personaggi parlano del bambino, immagine, lingua nella stanza e livello di lettura.](child-form)

Il livello di lettura stabilisce quanto è lungo un fumetto e quanto in fretta si riempie. Che cosa significa ogni livello sta sotto [leggere insieme](a-visit#reading-along).

## Le otto lingue {#languages}
say: L’area genitori segue il tuo browser. Nella stanza scriviamo nella lingua indicata nel profilo.
words: tedesco inglese francese spagnolo portoghese russo turco italiano traduzione parlare bilingue lingua

Tedesco, inglese, francese, spagnolo, portoghese, russo, turco e italiano. L’area genitori prende la lingua del browser, e puoi cambiarla in fondo alla pagina. La stanza parla la lingua del profilo, quindi due fratelli possono avere due lingue.

Scioglilingua, formule magiche e rime sono scritti per ogni lingua e non tradotti. Solo i testi tedeschi sono stati riletti da una persona madrelingua. Le altre lingue sono contrassegnate nell’elenco.

## Scegliere un modello linguistico {#language-model}
say: Uno piccolo e veloce. L’elenco indica quali. Con Ollama può girare a casa tua.
words: ia ai fornitore anthropic claude openai chatgpt gpt google gemini ollama locale offline chiave api condizioni età minori 13 18

L’elenco dei modelli viene dal fornitore, e quelli piccoli e veloci sono contrassegnati come consigliati. La stanza è fatta per loro, e sono quelli che costano meno.

| Fornitore | Che cosa dicono le sue condizioni sui bambini |
| --- | --- |
| Anthropic | I servizi per minori sono permessi con misure di protezione. Bisogna dire agli utenti che parlano con un’IA. |
| OpenAI | I servizi per minori sono permessi con misure di protezione. Sotto i 13 anni è richiesto che nessun dato venga conservato, e devi concordarlo tu con OpenAI. |
| Google | Le condizioni dell’API Gemini escludono i servizi per chi ha meno di 18 anni. |
| Ollama | Funziona sul tuo hardware. Niente esce di casa. |

*Situazione a dicembre 2026, senza valore di consulenza legale.*

Finora i personaggi sono stati provati solo con Claude Haiku. Un modello locale deve finire una scena entro 30 secondi e rispettare il formato. Se non ci riesce, i personaggi dicono solo frasi preparate.

Finché non scegli un modello, la stanza funziona in modalità demo: i personaggi rispondono con frasi preparate, e niente esce dal tuo server.

## Come accedono i genitori {#sign-in}
say: Con una passkey, ogni volta che entri nell’area genitori. Non c’è nessuna password.
words: login accedere accesso account password impronta volto persa dimenticata secondo partner madre padre passkey

Per il primo account serve il codice di configurazione del log, così l’istanza non appartiene a chi la trova per primo. L’area genitori chiede la passkey a ogni ingresso e si chiude quando esci o dopo dieci minuti di inattività.

{parents.invite} crea un link per il secondo genitore. Funziona una volta e per 15 minuti. Un tuo secondo dispositivo si aggiunge allo stesso modo, e con uno qualsiasi dei due rientri se perdi una passkey.

Se si perdono tutte le passkey, chi gestisce il server ottiene un nuovo codice di configurazione con `docker compose exec plauderkiste plauderkiste setup-code`. Profili e impostazioni restano come sono.

## Come si entra nella stanza {#devices}
say: I bambini non fanno login. Abbini il dispositivo una volta, e poi basta toccare la propria immagine.
words: login tablet portatile telefono computer abbinare codice rubato scollegare profilo fratelli tastiera app browser ipad android dispositivo

![La pagina iniziale su un dispositivo abbinato: la domanda “Chi chiacchiera oggi?” sopra le immagini di due bambini, Kim e Robin.](profiles)

Un dispositivo abbinato apre la vista dei bambini e nient’altro. Scegli tu quali profili mostra. Un dispositivo perso si scollega sotto {devices.title} e resta subito fuori.

Usa un computer con una tastiera vera. La stanza funziona anche su un tablet, ma quello che si scrive sul vetro non viene misurato.

## Backup, aggiornamenti e problemi {#running}
say: Il manuale operativo ha i comandi per backup e aggiornamenti, e una tabella per i problemi.
words: aggiornare aggiornamento backup copia ripristinare versione errore problema rotto guasto log bloccato

Due comandi vale la pena conoscerli. Il primo fa un backup mentre il server è in funzione, il secondo scarica una nuova versione:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Un backup conserva quello che l’istanza elimina più tardi, conversazioni comprese. Come ripristinarne uno, come tornare a una versione precedente e che cosa fare quando qualcosa non funziona è scritto nel [manuale operativo](docs/OPERATIONS.md).
