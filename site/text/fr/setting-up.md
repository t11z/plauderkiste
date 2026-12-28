---
title: Installation
lead: Pour la personne qui s’occupe du serveur. Il faut une machine avec Docker, une adresse en HTTPS et, pour de vraies conversations, un modèle de langage.
pixel: Bip. Trois éléments : Docker, une adresse en HTTPS, un modèle de langage.
funki: Pas encore de modèle ? La pièce marche sans. On ne connaît alors que quelques phrases.
---

## L’essayer sur une machine {#try-it}
say: Quatre commandes, et la pièce tourne sur votre ordinateur, sans HTTPS et sans modèle.
words: installer installation docker compose localhost tester essai rapide démarrer télécharger clone démo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

Le journal affiche un code de configuration. Ouvrez `http://localhost:8080` dans un navigateur sur la même machine, saisissez le code et créez votre clé d’accès. Un deuxième appareil ne peut pas se joindre ainsi : sans HTTPS, les navigateurs n’acceptent les clés d’accès que sur `localhost`.

## Une adresse pour la maison {#address}
say: La famille ouvre une adresse en HTTPS. Les clés d’accès sont liées à son nom : choisissez-le d’abord.
words: domaine nom hôte dns https tls certificat caddy nginx proxy vpn internet public url réseau adresse

Les clés d’accès appartiennent au nom d’hôte pour lequel elles ont été créées. S’il change, chaque parent a besoin d’une nouvelle clé d’accès et chaque appareil doit être associé de nouveau. Inscrivez l’adresse dans `PUBLIC_URL`, dans le fichier `.env`, et choisissez qui fournit HTTPS :

| HTTPS par | Ce qu’il faut |
| --- | --- |
| Caddy, qui est fourni | Un nom public qui pointe vers la machine, et les ports 80 et 443 ouverts. Démarrez avec `docker compose --profile caddy up -d`. |
| Votre propre proxy inverse | Dirigez-le vers `127.0.0.1:8080`. Il ne doit pas mettre en tampon la réponse de la pièce, sinon les bulles arrivent par à-coups. |
| Un réseau domestique sans nom public | Un certificat obtenu par un défi DNS, ou l’autorité de certification propre à Caddy, dont le certificat racine s’installe sur chaque appareil. |

Le réseau domestique ou un VPN est l’endroit recommandé. Les étapes de chaque méthode figurent dans le [manuel d’exploitation](docs/OPERATIONS.md#2-installation).

## Premiers pas dans l’espace parents {#first-steps}
say: Modèle de langage, ligne d’écoute, enfant, appareil. Après la quatrième étape, votre enfant peut commencer.
words: commencer profil configurer réglages créer surnom image adresse genre début

1. {model.title} : choisissez un fournisseur, saisissez la clé, choisissez un modèle. L’enregistrement fait un appel d’essai et indique combien de temps il a pris.
2. {helpline.title} : choisissez votre pays. Sans cela, la carte pour les soucis sérieux n’affiche pas de numéro.
3. {children.add} : surnom, image, langue et niveau de lecture. Les personnages emploient le surnom : un prénom suffit. Il peut y avoir douze profils.
4. {devices.pairThis} : sur l’appareil que votre enfant utilisera. Pour un autre, choisissez {devices.pairOther} et scannez le code là-bas.

![Le formulaire d’un profil d’enfant : surnom, manière dont les personnages parlent de l’enfant, image, langue dans la pièce et niveau de lecture.](child-form)

Le niveau de lecture détermine la longueur d’une bulle et la vitesse à laquelle elle se remplit. Ce que chaque niveau signifie se trouve sous [lire en même temps](a-visit#reading-along).

## Les huit langues {#languages}
say: L’espace parents suit votre navigateur. Nous écrivons dans la langue choisie pour votre enfant.
words: allemand anglais français espagnol portugais russe turc italien traduction parler bilingue langue

Allemand, anglais, français, espagnol, portugais, russe, turc et italien. L’espace parents prend la langue du navigateur, et vous pouvez en changer en bas de la page. La pièce parle la langue du profil de l’enfant : deux enfants peuvent donc avoir deux langues.

Les virelangues, les formules magiques et les rimes sont écrits pour chaque langue et non traduits. Seuls les textes allemands ont été relus par une personne dont c’est la langue maternelle. Les autres langues sont signalées dans la liste.

## Choisir un modèle de langage {#language-model}
say: Un petit, rapide. La liste indique lesquels. Avec Ollama, il peut tourner chez vous.
words: ia fournisseur anthropic claude openai chatgpt gpt google gemini ollama local hors ligne clé api conditions âge moins 13 18

La liste des modèles vient du fournisseur, et les petits modèles rapides y sont recommandés. La pièce a été conçue pour eux, et ce sont les moins chers.

| Fournisseur | Ce que disent ses conditions sur les enfants |
| --- | --- |
| Anthropic | Les services pour mineurs sont permis avec des mesures de protection. Il faut dire aux utilisateurs qu’ils parlent à une IA. |
| OpenAI | Les services pour mineurs sont permis avec des mesures de protection. Pour les enfants de moins de 13 ans, l’absence totale de conservation des données est exigée, et c’est à vous d’en convenir avec OpenAI. |
| Google | Les conditions de l’API Gemini excluent les services destinés aux moins de 18 ans. |
| Ollama | Fonctionne sur votre propre matériel. Rien ne quitte la maison. |

*État de décembre 2026, sans valeur de conseil juridique.*

Jusqu’ici, les personnages n’ont été essayés qu’avec Claude Haiku. Un modèle local doit terminer une scène en 30 secondes et respecter le format. S’il n’y arrive pas, les personnages ne disent que des phrases préparées.

Tant que vous n’avez pas choisi de modèle, la pièce fonctionne en mode démo : les personnages répondent avec des phrases préparées, et rien ne quitte votre serveur.

## Comment les parents se connectent {#sign-in}
say: Avec une clé d’accès, à chaque entrée dans l’espace parents. Il n’y a pas de mot de passe.
words: connexion connecter identifier compte mot passe empreinte visage perdu oublié deuxième partenaire mère père clé

Le premier compte a besoin du code de configuration affiché dans le journal, pour que l’instance n’appartienne pas à la première personne qui la trouve. L’espace parents demande la clé d’accès à chaque entrée et se ferme quand vous le quittez ou après dix minutes sans activité.

{parents.invite} crée un lien pour le deuxième parent. Il fonctionne une fois et pendant 15 minutes. Vous ajoutez un deuxième appareil à vous de la même façon, et chacun des deux vous permet de revenir si une clé d’accès est perdue.

Si toutes les clés d’accès sont perdues, la personne qui s’occupe du serveur affiche un nouveau code de configuration avec `docker compose exec plauderkiste plauderkiste setup-code`. Les enfants et les réglages restent tels quels.

## Comment un enfant entre {#devices}
say: Les enfants ne se connectent pas. Vous associez l’appareil une fois, et votre enfant touche son image.
words: connexion tablette ordinateur portable téléphone associer code volé dissocier profil frère sœur clavier application navigateur ipad android appareil

![La page d’accueil d’un appareil associé : la question « Qui discute aujourd’hui ? » au-dessus des images de deux enfants, Kim et Robin.](profiles)

Un appareil associé ouvre la vue des enfants et rien d’autre. Vous choisissez les profils qu’il montre. Un appareil perdu se dissocie sous {devices.title} et est aussitôt bloqué.

Prenez un ordinateur avec un vrai clavier. La pièce fonctionne aussi sur une tablette, mais ce qu’un enfant tape sur une vitre n’est pas mesuré.

## Sauvegardes, mises à jour et pannes {#running}
say: Le manuel d’exploitation a les commandes pour les sauvegardes et les mises à jour, et un tableau des pannes.
words: mise jour mettre sauvegarde restaurer version erreur problème cassé dépannage journal plantage bloqué panne

Deux commandes sont bonnes à connaître. La première fait une sauvegarde pendant que le serveur tourne, la seconde récupère une nouvelle version :

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Une sauvegarde garde ce que l’instance supprime plus tard, conversations comprises. Comment en restaurer une, comment revenir à une version antérieure et que faire quand quelque chose ne marche pas : tout cela figure dans le [manuel d’exploitation](docs/OPERATIONS.md).
