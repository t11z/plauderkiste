---
title: Mémoire et vie privée
lead: Ce que les personnages retiennent, ce que votre serveur garde et pendant combien de temps, et ce qui quitte la maison.
knurr: Ce qui se dit à bord reste à bord. Sauf si vous avez engagé un nuage.
lotte: Que dit la sauvegarde au bouton « Supprimer » ? Tu en as oublié !
---

## Ce que les personnages retiennent {#memory}
say: Les trois dernières visites, jusqu’à quarante faits, et ce qui va arriver. Le match de foot, par exemple.
words: souvenir retenir oublier savoir faits chien animal nom ami rappeler dernière mémoire souviennent souviens

Après chaque visite, le modèle de langage la résume. Les personnages connaissent les trois dernières visites, jusqu’à 40 faits brefs (« a un lapin ») et jusqu’à huit choses encore ouvertes (« le match est samedi »). Ils partagent ce qu’ils savent : un enfant n’a donc pas à tout raconter deux fois. Les frères et sœurs ont des mémoires séparées.

Les noms de famille, les adresses et les numéros de téléphone ne doivent pas être retenus. Le programme filtre les numéros de téléphone. Pour le reste, il y a une consigne au modèle et aucune garantie. Un souci est gardé 14 jours comme une indication sans détails, pour que personne n’en parle maladroitement.

## Réinitialiser la mémoire {#reset}
say: Un bouton, et nous ne savons plus rien des visites passées. Les étoiles et les objets restent.
words: oublier effacer vider supprimer mémoire recommencer zéro annuler

{children.resetMemory} se trouve à côté de chaque enfant. C’est irréversible. Les étoiles, les objets de la boutique et les progrès au clavier restent. Vous pouvez réinitialiser la mémoire, pas la lire : ce qu’un enfant a raconté aux personnages ne vous est pas montré.

## Le texte des conversations {#wording}
say: Trente jours. Vous pouvez choisir de zéro à quatre-vingt-dix.
words: historique transcription journal lire messages discussion garder conserver durée espionner voir écrit écrire texte

La pièce garde ce qui a été écrit pour que votre enfant puisse le relire. Au bout de 30 jours, c’est supprimé. Sous {retention.title}, vous pouvez choisir jusqu’à 90 jours, ou {retention.visit}.

L’espace parents ne montre pas les conversations. Rien ne l’empêche pourtant tout à fait : qui ouvre le profil de l’enfant sur un appareil associé peut y lire l’historique.

## Ce qui est enregistré, et combien de temps {#stored}
say: Cela dépend : le texte trente jours, les remarques quatre-vingt-dix, les sujets un an, les étoiles tant que le profil existe.
words: données base rgpd conservation stockage garder jours mois protection enregistrer

| Quoi | Combien de temps |
| --- | --- |
| Le texte des conversations | 30 jours, ou de 0 à 90 selon votre choix |
| Les remarques sur des soucis | 90 jours |
| Les sujets des visites | 12 mois |
| Ce que le modèle a coûté | 13 mois |
| Ce que les parents ont modifié | 12 mois |
| La mémoire des personnages | jusqu’à ce que vous la réinitialisiez |
| Les progrès au clavier, les étoiles, les objets de la boutique | jusqu’à ce que vous supprimiez le profil |

Tout se trouve dans une seule base de données sur votre serveur. Elle n’est pas chiffrée, à l’exception des clés des fournisseurs. La liste complète figure dans la [spécification](docs/SPECIFICATION.md#16-data-and-privacy).

## Ce qui quitte la maison {#leaving-home}
say: Avec un modèle dans le cloud : ce que votre enfant écrit. Avec Ollama : rien.
words: cloud fournisseur serveur internet envoyer télémétrie suivi tiers usa partager téléverser hors ligne transmettre google openai anthropic

Avec Anthropic, OpenAI ou Google, chaque message part chez ce fournisseur, avec le surnom, les dernières lignes et la mémoire. Ce qu’il y devient dépend des [conditions du fournisseur](setting-up#language-model). Avec Ollama, tout reste sur votre matériel.

En dehors de cela, il n’y a que la [notification](worries#switches), si vous en avez configuré une. Le programme n’envoie pas de données d’utilisation et ne cherche pas de mises à jour. Les polices, les images et les sons viennent de votre propre serveur.

## Supprimer le profil d’un enfant {#deleting}
say: Tout ce qui concerne cet enfant disparaît de la base. Vos sauvegardes l’ont encore.
words: retirer effacer compte oubli sauvegarde définitivement supprimer droit profil

{app.remove}, à côté de l’enfant, supprime tout ce qui lui appartient. Une ligne reste douze mois dans la liste de ce que les parents ont modifié, avec le surnom et la date. Les sauvegardes faites auparavant gardent les données jusqu’à ce que vous les supprimiez.
