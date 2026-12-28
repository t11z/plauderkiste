---
title: Temps et coûts
lead: Deux limites que vous pouvez fixer : des minutes par jour pour chaque enfant et des dollars par mois pour le modèle de langage.
bolle: Quand le temps est écoulé, l’un de nous dit bonne nuit, et on va tous dormir.
hugo: Chaque appel est sur ma liste. Avec son prix. En dollars.
---

## La limite quotidienne {#daily-limit}
say: Trente minutes par jour, sauf si vous changez : de 10 à 120, ou pas de limite.
words: temps écran minutes heure longtemps jouer prolonger plus aujourd’hui coucher fin arrêter jour durée

Chaque enfant commence avec 30 minutes par jour. Dans l’espace parents, sous {children.title}, {children.time}, vous choisissez entre 10 et 120 minutes ou {time.none}. Un changement s’applique aussitôt. Un bouton y ajoute 15 minutes pour aujourd’hui, plusieurs fois si vous voulez.

Trois minutes avant la fin, les personnages commencent à conclure, et aucun nouveau jeu ne démarre. Puis l’un d’eux dit bonne nuit, et la pièce dort jusqu’au lendemain. Aucun compte à rebours ne s’affiche.

![La pièce endormie : tous les personnages ont les yeux fermés, et une ligne dit que tout le monde dort.](night)

Un message que votre enfant envoie dans les deux minutes qui suivent la fin reçoit encore une réponse, au cas où il serait important.

## Pourquoi tout le monde dort {#asleep}
say: Le temps du jour est écoulé, ou le budget est épuisé. La phrase dans la pièce dit lequel.
words: dormir nuit marche fonctionne répond bloqué réveiller pourquoi fermé fatigué endormi panne

| Ce que dit la pièce | Raison | Ce qui la réveille |
| --- | --- | --- |
| {room.night} | La limite quotidienne est atteinte. | Le lendemain, ou des minutes ajoutées par vous. |
| {room.pause} | Le budget est atteint. | La période suivante, ou un budget plus élevé. |
| {room.asleep} | Dix minutes sans message. | Votre enfant, d’un clic. |
| {room.resting} | Le modèle de langage n’a pas répondu trois fois de suite. | Le message suivant. L’espace parents dit ce qui ne va pas. |

## Ce que coûte une visite {#price}
say: Environ deux centimes de dollar avec un petit modèle. Avec un modèle moyen, 30 à 40.
words: prix argent cher coûter coûte dollar euro facture payer centime gratuit jetons tarif

| Modèle | Une visite de 40 messages |
| --- | --- |
| Petite classe, par exemple Claude Haiku | environ 2 centimes de dollar |
| Classe moyenne, par exemple Claude Sonnet | 30 à 40 centimes de dollar |
| Ollama sur votre propre matériel | votre électricité |

*Aux prix de décembre 2026.*

Plauderkiste ne coûte rien. Vous payez le fournisseur du modèle, sur votre propre compte.

## L’aperçu des coûts {#overview}
say: Ce qui a été dépensé depuis le début du mois, pour quel enfant, pour quoi, et où cela mène.
words: consommation statistiques mois période détail prévision estimation dépenses coûts

![L’aperçu des coûts : le montant depuis le début de la période, une prévision, le budget et un tableau par enfant, par tâche et par modèle.](cost)

{cost.title}, dans l’espace parents, répartit le montant par enfant, par tâche et par modèle. Une période commence le premier du mois ou le jour que vous choisissez. Les chiffres sont une estimation d’après une liste de prix livrée avec la version. Pour un modèle sans prix, vous pouvez en saisir un. C’est la facture du fournisseur qui fait foi.

## Fixer un budget {#budget}
say: Vous donnez un montant. À 80 %, je vous préviens, et si vous voulez, la pièce se repose à 100.
words: limite maximum plafond arrêter dépenses avertissement contrôle budget

{cost.setBudget} prend un montant par période. À partir de 80 %, l’aperçu affiche un avertissement. Si la case est cochée, les personnages se reposent une fois le montant atteint, pour tous les enfants, jusqu’à la période suivante.

L’arrêt peut être décalé de quelques centimes, parce que la vérification a lieu après chaque appel. Fixez aussi une limite de dépenses chez le fournisseur. Celle-là tient même si quelque chose tourne mal ici.
