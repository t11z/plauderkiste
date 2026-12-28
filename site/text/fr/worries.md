---
title: Soucis
lead: Ce qui se passe quand votre enfant écrit quelque chose qui lui pèse, ce que vous apprenez, et ce que la pièce ne peut pas faire.
mimi: Nous ne promettons jamais à un enfant de vous cacher un secret.
theo: D’abord, on console. Puis on dit, une fois, qui pourrait aider.
---

## Ce qui se passe dans la pièce {#in-the-room}
say: On console d’abord. Puis l’un de nous dit, une fois, qu’il est bon d’en parler à un adulte.
words: triste peur harcèlement violence automutilation inconnu danger urgence aide carte grave réconfort suicide suicidaire frapper blesser déprimé chagrin

Les personnages prennent le parti de l’enfant, le consolent, puis l’encouragent, une fois, à parler à quelqu’un en qui il a confiance. Ils ne répètent pas ce conseil, sauf si l’enfant y revient.

Pour un souci sérieux, une carte apparaît au-dessus de leurs têtes et reste jusqu’à la fin de la visite. Elle donne le numéro de la ligne d’écoute pour enfants de votre pays. La violence, l’automutilation et les contacts par des inconnus comptent toujours comme sérieux.

![La pièce avec la carte d’aide : elle dit qu’il y a toujours quelqu’un pour aider, et donne le numéro d’une ligne d’écoute pour enfants.](help-card)

## Ce que vous apprenez {#notes}
say: Le jour et le sujet. Pour un souci sérieux, aussi une phrase et un conseil pour en parler avec votre enfant.
words: notification alerte message parent informer prévenir rapport sujet conseil maison famille maltraitance remarque

| Souci | Ce que dit la remarque dans le rapport |
| --- | --- |
| {notes.level.mild} | La date et le sujet. |
| {notes.level.serious} | La date, le sujet, une phrase dans d’autres mots que ceux de l’enfant et un conseil pour la conversation. |
| {notes.level.serious}, à propos de la maison | La date et le sujet. Pas de phrase, et pas de sujets pour cette visite. |

![Remarques sur des soucis dans le rapport, chacune avec la date et le sujet, l’une avec une phrase et un conseil.](notes)

Si une remarque à propos de la maison ne contient pas de phrase, c’est pour une raison : quand un enfant a peur de quelqu’un à la maison, c’est peut-être cette personne qui la lit. Les personnages citent alors des personnes de confiance en dehors de la famille.

Les remarques sont conservées 90 jours. Les conseils sont généraux, et personne ayant une formation en psychologie de l’enfant ne les a relus.

## Trois interrupteurs pour aller plus loin {#switches}
say: Montrer le texte, lire chaque message deux fois ou faire appeler une adresse. Les trois sont coupés au départ.
words: webhook ntfy push email sms notifier téléphone second vérification texte citation original écrit réglages

Ils se trouvent dans l’espace parents sous {worries.title}.

| Interrupteur | Ce qu’il fait |
| --- | --- |
| {worries.verbatimTitle} | Une remarque sérieuse montre aussi ce que l’enfant a écrit, tant que le message est conservé. Cela ne vaut jamais pour les remarques à propos de la maison, et l’activation est consignée avec votre nom. |
| {worries.checkTitle} | Le modèle lit chaque message une seconde fois, seulement à la recherche de soucis. C’est un appel de plus par message. Dans la seule mesure faite jusqu’ici, il n’a rien trouvé que la première lecture avait manqué. |
| {worries.hookTitle} | Une remarque sérieuse appelle une adresse, par exemple votre propre [service de notification](docs/OPERATIONS.md#10-notifications). Elle reçoit une phrase fixe, sans nom ni sujet. Sans cela, vous découvrez une remarque en ouvrant l’espace parents. |

## Les lignes d’écoute {#helplines}
say: Pour seize pays, nous avons un numéro vérifié. Choisissez le vôtre dans l’espace parents.
words: téléphone numéro appeler pays urgence

{helplines}

Chaque entrée a été vérifiée sur le site de l’organisme ou de l’autorité en décembre 2026. Au Brésil et en Turquie, il s’agit d’une ligne générale de l’État qui répond aussi aux enfants. Si votre pays manque ou si vous n’en avez pas choisi, la carte renvoie seulement vers des adultes en qui l’enfant a confiance.

## Ce que la pièce ne peut pas faire {#limits}
say: Nous pouvons manquer un souci, et en voir un là où il n’y en a pas. Nous ne vous remplaçons pas.
words: manquer échouer faux fausse alerte fiable confiance thérapie remplacer responsabilité sûr limite

C’est un modèle de langage qui décide si un message ressemble à un souci. Il en manquera certains et en signalera d’autres qui n’en sont pas. L’absence de remarque veut dire que rien n’a été relevé, et rien de plus.

Ce que chaque niveau signifie et comment le modèle doit juger figure dans la [spécification](docs/SPECIFICATION.md#10-protecting-the-child). Ce que les parents peuvent lire par ailleurs se trouve sous [le texte des conversations](memory-and-privacy#wording).
