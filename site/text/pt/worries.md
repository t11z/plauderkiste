---
title: Preocupações
lead: O que acontece quando a criança escreve sobre algo que pesa, do que você fica sabendo e o que a sala não pode fazer.
mimi: Nunca prometemos a uma criança guardar um segredo de você.
theo: Primeiro consolamos. Depois dizemos, uma vez, quem poderia ajudar.
---

## O que acontece na sala {#in-the-room}
say: Primeiro consolamos. Depois um de nós diz, uma vez, que é bom contar a um adulto.
words: triste medo bullying violência automutilação estranho perigo emergência ajuda cartão grave consolo suicídio suicida bater machucar deprimida tristeza

Os personagens ficam do lado da criança, consolam e depois a incentivam, uma vez, a falar com alguém em quem ela confia. Eles não repetem o conselho, a não ser que a criança volte ao assunto.

Com uma preocupação séria, um cartão aparece acima da cabeça deles e fica até o fim da visita. Ele traz a linha de ajuda para crianças do seu país. Violência, automutilação e contato por estranhos sempre contam como sérios.

![A sala com o cartão de ajuda: ele diz que ninguém precisa enfrentar isso sem ajuda e traz o número de uma linha de ajuda para crianças.](help-card)

## Do que você fica sabendo {#notes}
say: O dia e o tema. Se for sério, também uma frase e uma dica para a conversa com a criança.
words: notificação alerta mensagem responsáveis informar avisar relatório tema dica casa família maus-tratos aviso

| Preocupação | O que diz o aviso no relatório |
| --- | --- |
| {notes.level.mild} | Data e tema. |
| {notes.level.serious} | Data, tema, uma frase com outras palavras que não as da criança e uma dica para a conversa. |
| {notes.level.serious}, sobre a casa | Data e tema. Sem frase, e sem temas para essa visita. |

![Avisos sobre preocupações no relatório, cada um com data e tema, um deles com uma frase e uma dica.](notes)

Um aviso sobre a casa vem sem a frase por um motivo: se a criança tem medo de alguém em casa, pode ser justamente essa pessoa quem lê. Os personagens citam então pessoas de confiança fora da família.

Os avisos ficam guardados por 90 dias. As dicas são gerais, e ninguém com formação em psicologia infantil as revisou.

## Três chaves para mais {#switches}
say: Mostrar o texto, ler cada mensagem duas vezes ou chamar um endereço. As três começam desligadas.
words: webhook ntfy push e-mail sms notificar telefone segunda verificação texto citação original escreveu configurações

Elas estão na área dos responsáveis, em {worries.title}.

| Chave | O que ela faz |
| --- | --- |
| {worries.verbatimTitle} | Um aviso sério mostra também o que a criança escreveu, enquanto a mensagem ainda estiver guardada. Isso nunca vale para avisos sobre a casa, e ligar a chave fica registrado com o seu nome. |
| {worries.checkTitle} | O modelo lê cada mensagem uma segunda vez, só em busca de preocupações. É uma chamada a mais por mensagem. Na única medição até agora, ele não achou nada que a primeira leitura tivesse deixado passar. |
| {worries.hookTitle} | Um aviso sério chama um endereço, por exemplo o seu próprio [serviço de notificação](docs/OPERATIONS.md#10-notifications). Ele recebe uma frase fixa, sem nome nem tema. Sem isso, você fica sabendo de um aviso ao abrir a área dos responsáveis. |

## As linhas de ajuda {#helplines}
say: Para dezesseis países temos um número conferido. Escolha o seu na área dos responsáveis.
words: telefone número ligar país emergência

{helplines}

Cada número foi conferido no site da organização ou autoridade em dezembro de 2026. No Brasil e na Turquia é uma linha geral do Estado que também atende crianças. Se o seu país não está na lista ou você não escolheu nenhum, o cartão só indica adultos em quem a criança confia.

## O que a sala não pode fazer {#limits}
say: Podemos deixar passar uma preocupação, e ver uma onde não há. Não substituímos você.
words: falhar perder errado falso alarme confiável confiar terapia substituir responsabilidade seguro limite

Um modelo de linguagem decide se uma mensagem parece uma preocupação. Ele vai deixar passar algumas e avisar de outras que não são. Não haver aviso significa que nada foi notado, e só isso.

O que significa cada nível e como o modelo deve julgar está na [especificação](docs/SPECIFICATION.md#10-protecting-the-child). O que mais os responsáveis podem ler está em [o texto das conversas](memory-and-privacy#wording).
