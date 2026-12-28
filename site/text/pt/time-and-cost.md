---
title: Tempo e custos
lead: Dois limites que você pode definir: minutos por dia para cada criança e dólares por mês para o modelo de linguagem.
bolle: Quando o tempo acaba, um de nós dá boa-noite, e todos vamos dormir.
hugo: Cada chamada está na minha lista. Com o preço. Em dólares.
---

## O limite diário {#daily-limit}
say: Trinta minutos por dia, a não ser que você mude: de 10 a 120, ou sem limite.
words: tempo tela minutos hora quanto brincar jogar prolongar mais hoje dormir fim parar dia duração

Cada criança começa com 30 minutos por dia. Na área dos responsáveis, em {children.title}, {children.time}, você escolhe entre 10 e 120 minutos ou {time.none}. Uma mudança vale na hora. Um botão ali acrescenta 15 minutos para hoje, mais de uma vez se você quiser.

Três minutos antes do fim, os personagens começam a encerrar, e nenhum jogo novo começa. Então um deles dá boa-noite, e a sala dorme até amanhã. Não há contagem regressiva na tela.

![A sala dormindo: todos os personagens estão de olhos fechados, e uma linha diz que todo mundo está dormindo.](night)

Uma mensagem que a criança envia até dois minutos depois do fim ainda recebe resposta, caso seja importante.

## Por que todos estão dormindo {#asleep}
say: O tempo do dia acabou, ou o orçamento acabou. A frase na sala diz qual dos dois.
words: dormir dormindo noite funciona responde bloqueado acordar por que fechado cansado

| O que a sala diz | Motivo | O que a acorda |
| --- | --- | --- |
| {room.night} | O limite diário foi atingido. | O dia seguinte, ou mais minutos dados por você. |
| {room.pause} | O orçamento foi atingido. | O próximo período, ou um orçamento maior. |
| {room.asleep} | Dez minutos sem mensagem. | A criança, com um toque. |
| {room.resting} | O modelo de linguagem não respondeu três vezes seguidas. | A próxima mensagem. A área dos responsáveis diz o que há de errado. |

## Quanto custa uma visita {#price}
say: Uns dois centavos de dólar com um modelo pequeno. Com um médio, são de 30 a 40.
words: preço dinheiro caro barato custar custa dólar euro fatura conta pagar centavo grátis tokens real

| Modelo | Uma visita com 40 mensagens |
| --- | --- |
| Classe pequena, por exemplo Claude Haiku | cerca de 2 centavos de dólar |
| Classe média, por exemplo Claude Sonnet | de 30 a 40 centavos de dólar |
| Ollama no seu próprio equipamento | a sua conta de luz |

*Com preços de dezembro de 2026.*

A Plauderkiste em si não custa nada. Você paga ao provedor do modelo, em uma conta sua.

## O resumo dos custos {#overview}
say: O que foi gasto desde o começo do mês, com qual criança, em quê, e para onde vai.
words: consumo uso estatísticas mês período detalhamento previsão estimativa gastos custos

![O resumo dos custos: o valor desde o começo do período, uma previsão, o orçamento e uma tabela por criança, tarefa e modelo.](cost)

{cost.title}, na área dos responsáveis, divide o valor por criança, por tarefa e por modelo. Um período começa no dia primeiro do mês ou no dia que você escolher. Os números são uma estimativa com base em uma lista de preços que vem com a versão. Para um modelo sem preço, você pode informar um. O que vale é a fatura do provedor.

## Definir um orçamento {#budget}
say: Você diz um valor. Aos 80 % eu aviso, e se você quiser, a sala descansa ao chegar a 100.
words: limite máximo teto parar gastar alerta controle orçamento

{cost.setBudget} pede um valor por período. A partir de 80 %, o resumo mostra um alerta. Com a caixa marcada, os personagens descansam quando o valor é atingido, para todas as crianças, até o período seguinte.

A parada pode errar por alguns centavos, porque a conferência é feita depois de cada chamada. Defina também um limite de gastos no provedor. Esse vale mesmo que algo aqui dê errado.
