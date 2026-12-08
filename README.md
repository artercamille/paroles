# 🎤 N'oubliez pas les barres — édition rap français

Un jeu navigateur façon *N'oubliez pas les paroles*, 100 % rap français, à jouer entre potes sur un seul écran (idéalement l'ordi branché à la télé).

## Le déroulé

1. **Manche 1, les thèmes** : 5 thèmes à 50, 40, 30, 20 et 10 points. Le Maestro puis le challenger en choisissent 2 chacun, avec 2 chansons au choix par thème. La musique se coupe, tu chantes, tu tapes les paroles manquantes, puis tu bloques. Il faut tous les mots pour marquer.
2. **Manche 2, la même chanson** : le moins bien classé part dans le fauteuil (casque sur les oreilles). L'autre chante une chanson avec 4 coupures (10/20/30/40) et peut s'arrêter après chaque bonne réponse. Ensuite, celui du fauteuil revient et doit passer devant.
3. **La finale** : 1 000 → 2 000 → 5 000 → 10 000 → 20 000 €. Il y a 2 chansons au choix par palier, et tu peux t'arrêter à tout moment. Une erreur et tu repars sans rien. Le Maestro garde sa cagnotte d'une émission à l'autre.

Il y a aussi un mode **Entraînement**, avec des chansons au hasard et une série à battre.

## Deux façons de jouer une chanson (automatique)

- **Sans paroles collées 🎧** : la musique tourne une trentaine de secondes puis se coupe d'un coup. Tu chantes la suite, on écoute la vraie suite et les potes jugent (✔ / ✘). Les 20 sons du catalogue marchent direct.
- **Avec paroles collées 🎤** : tu chantes 30 s en karaoké, la musique se coupe, des tirets remplacent les mots, tu tapes les paroles et elles sont corrigées automatiquement. Ensuite, la musique reprend.

## Mettre les paroles à l'écran (optionnel)

Le catalogue contient 20 titres, avec les liens YouTube déjà remplis (`js/catalogue.js`). **Les paroles ne sont pas dans le dépôt** : tu les colles toi-même dans l'éditeur (🎛️ *Paroles à l'écran*) :

1. **Paroles** : le bouton 🔎 ouvre la recherche de paroles de la chanson, tu copies et tu colles. Les `[Refrain]` sont ignorés, et les mots entre parenthèses ne sont jamais à trouver.
2. **Synchro** : la chanson tourne, tu appuies sur `Espace` au début de chaque ligne. Ensuite, tu peux ajuster chaque ligne de ±0,2 s.

Le passage à trouver est **tiré au hasard à chaque partie**, et il est plus long à chaque palier de la finale.

Tout est sauvegardé dans le navigateur. **Pense à faire ⬇ Exporter** pour garder une copie `.json` de ta bibliothèque, et ⬆ Importer pour la récupérer sur un autre PC. Ne mets pas ce fichier dans le dépôt.

Tu peux ajouter tes propres sons avec « + Ajouter » (titre, artiste, thème, lien YouTube).

## Lancer le jeu

YouTube refuse de lire les vidéos si le fichier est ouvert en double-cliquant. Il faut passer par un serveur :

- **En ligne** : *Settings → Pages → Deploy from branch → main / root* sur GitHub. Le jeu sera sur `https://<toi>.github.io/<dépôt>/`.
- **En local** : `npm start`, puis ouvre http://localhost:8080.

Une vidéo bloquée (« lecture désactivée hors YouTube ») se remplace en changeant le lien dans l'éditeur.

## Publier une mise à jour

Avant chaque commit qui touche au code : `npm run bump`. Ça change le numéro de version pour que les navigateurs chargent la nouvelle version au lieu de l'ancienne en cache.

## Tests

```
npm test
```

## Structure

```
index.html
css/style.css
js/app.js        accueil, règles, navigation
js/game.js       plateau + déroulé de l'émission + entraînement
js/round.js      une chanson : karaoké synchro, coupure, saisie, révélation
js/editor.js     éditeur paroles / synchro / passage, import-export
js/lyrics.js     découpage, passages auto, correction tolérante
js/catalogue.js  la liste des sons
js/store.js      sauvegarde locale
js/yt.js         lecteur YouTube
js/sound.js      bruitages
```
