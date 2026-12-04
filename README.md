# SurfQuest — Surfrider Platform

Projet **Nuit de l’Info 2026**. SurfQuest aide à préparer une sortie de surf, à consulter les conditions côtières et à signaler une pollution. Le mode traversée reste utilisable après une coupure de réseau, une fois l’application chargée en ligne.

| Élément du rendu | Accès |
| --- | --- |
| Démo en ligne | **URL publique à renseigner avant le dépôt du rendu.** |
| Code source | [Rzaiguiiheb/Surfrider-platform](https://github.com/Rzaiguiiheb/Surfrider-platform) |
| Démo vidéo | Facultative, non fournie ici. |

## Parcours de démonstration

1. **The lineup** : choisir un point côtier, par exemple Cap Serrat Beach. Open-Meteo fournit les conditions météo et marines pour 47 points, dont 23 en Tunisie. **Hourly coastal weather** affiche les six prochaines heures de température, humidité et vent. Les prévisions ne remplacent pas les consignes de sécurité locales.
2. **Surf gear** : choisir le niveau, indiquer si des conditions froides sont attendues, puis tester les deux champs de conseil produit. À **70 kg**, la planche débutant affichée n’est pas conseillée pour ce poids ; à **15 °C**, la combinaison est dans sa plage de température indiquée. Les quatre fiches ont des photos et renvoient vers les pages Decathlon publiques. Les tarifs sont des exemples, pas des prix ou stocks en direct.
3. **The crossing → Play the wheel** : essayer la roulette et le dé haut/bas sans compte, avec 12 points d’entraînement. Pour vérifier le mode hors connexion, ouvrir le build de production en ligne, recharger une fois, puis passer le navigateur en mode hors ligne et relancer le jeu. Les points et jetons n’ont aucune valeur marchande.
4. **Protect a spot** : avec un compte de démonstration confirmé et le profil local activé sur un appareil privé, enregistrer un signalement test. **Pending delivery** signifie qu’il est stocké localement. Après reconnexion et authentification valide, **Received** signifie que le serveur a confirmé sa réception.

## Lancer le projet

**Prérequis :** Node.js 24, npm 11. Docker et un projet Supabase sont nécessaires pour tester les fonctionnalités authentifiées et la synchronisation complète.

```bash
git clone https://github.com/Rzaiguiiheb/Surfrider-platform.git
cd Surfrider-platform
npm install
```

### Démarrage rapide : jeu en mode invité

```bash
npm run build -w @ocean-pulse/web
npm run preview -w @ocean-pulse/web
```

Ouvrir [http://localhost:4173/#travel](http://localhost:4173/#travel). Le jeu invité fonctionne sans API ni compte ; dans ce cas, le badge peut afficher **Offline** et les données météo en direct ne sont pas disponibles.

### Application complète : météo, compte et signalements

1. Lancer PostgreSQL avec `docker compose up -d`.
2. Copier `apps/api/.env.example` vers `apps/api/.env` et `apps/web/.env.example` vers `apps/web/.env.local`.
3. Régler `DATABASE_URL` selon le Compose fourni : `postgresql://ocean:ocean_test@127.0.0.1:5432/ocean`. Ces identifiants sont réservés à la base de démonstration locale.
4. Pour l’authentification, renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` côté web, puis `AUTH_ISSUER`, `AUTH_AUDIENCE` et `AUTH_JWKS_URL` côté API pour **le même projet Supabase**. Ne jamais mettre de clé secrète dans une variable `VITE_`.
5. Exposer aussi `DATABASE_URL` au terminal de migration si nécessaire (PowerShell : `$env:DATABASE_URL = "..."`; Bash : `export DATABASE_URL="..."`), puis lancer :

```bash
npm run db:generate
npm run db:migrate:deploy -w @ocean-pulse/api
# Terminal 1
npm run dev:api

# Terminal 2
npm run build -w @ocean-pulse/web
npm run preview -w @ocean-pulse/web
```

Ouvrir [http://localhost:4173](http://localhost:4173). Vérifier l’API sur [http://localhost:3001/health/live](http://localhost:3001/health/live). Privilégier un compte de test déjà confirmé pour ne pas dépendre de l’envoi d’un courriel pendant la démonstration. Utiliser le build de production, et non `npm run dev`, pour tester le service worker et le rechargement hors ligne.

## Choix techniques, usage de l’IA et difficultés

- **React, TypeScript et Vite** pour l’interface ; **Express, Prisma et PostgreSQL** pour l’API et la persistance des données distantes ; **Supabase Auth** pour les comptes.
- **Hors connexion :** le service worker met en cache les ressources de l’interface. IndexedDB conserve notamment les signalements, la file d’envoi et les activités locales. Les réponses API et les jetons d’accès ne sont pas mis dans le cache statique. Le profil local est un accès hors ligne, pas une authentification.
- **Reconnexion et doublons :** les signalements partent avec un identifiant stable. Une répétition identique ne doit pas créer un second signalement. Le badge combine les événements réseau du navigateur avec une vérification de l’API.
- **Sources externes :** les prévisions utilisent les API Weather et Marine d’[Open-Meteo](https://open-meteo.com/). La page équipement utilise un catalogue d’exemple et des illustrations de secours si les photos sont indisponibles.
- **IA :** l’IA a assisté le développement, la rédaction et la préparation des tests. Aucun modèle ni service d’IA n’est intégré au jeu : la roulette et le dé utilisent un tirage local avec `crypto.getRandomValues()`. Les conseils produit sont fondés sur des règles explicites, pas sur un modèle.
- **Difficultés rencontrées :** conserver l’interface disponible au rechargement hors ligne, distinguer une sauvegarde locale d’une livraison confirmée, et présenter des fiches matériel sans prétendre disposer d’un flux commercial Decathlon officiel.

## Vérifications et limites

```bash
npm run check
```

La version de la démo vérifiée a passé **79 tests automatisés**. Chromium a aussi servi à vérifier la roue, le rechargement hors ligne et l’affichage de la salle sur ordinateur et mobile. Le scénario Getlink complet de 35 minutes, une mesure mémoire officielle et la synchronisation bout en bout des décisions Data Detective ne sont pas présentés comme validés.

- [Contrats de l’API surf](docs/surf-api.md)
- [Protocole de test hors ligne](docs/getlink-offline-test.md)
- [Crédit de la photo de roulette](docs/crossing-photo.md)
