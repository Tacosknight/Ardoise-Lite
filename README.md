<div align="center">

<img src="./src/assets/icon-preview.png" alt="Icône Ardoise Lite" width="96" />

# Ardoise Lite

**Application mobile de partage de dépenses entre amis — 100 % locale, sans compte, sans serveur ni publicité.**

[![CI](https://github.com/Tacosknight/Ardoise-Lite/actions/workflows/ci.yml/badge.svg)](https://github.com/Tacosknight/Ardoise-Lite/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Tacosknight/Ardoise-Lite?color=C9A96E)](https://github.com/Tacosknight/Ardoise-Lite/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-C9A96E.svg)](./LICENSE)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-0B0B0C.svg?logo=expo&logoColor=F4F1EA)](https://expo.dev)

[Téléchargement](#installation-android) · [Fonctionnalités](#fonctionnalités) · [Architecture](#architecture-du-projet) · [Développement](#développement-local)

</div>

---

## À propos

**Ardoise Lite** permet de suivre les dépenses communes d'un voyage, d'une colocation ou d'un événement directement depuis votre téléphone. Toutes les données sont stockées localement dans une base SQLite et les montants sont calculés en unités mineures entières afin d'éviter toute erreur d'arrondi.

> [!NOTE]
> L'application fonctionne intégralement hors-ligne et ne collecte aucune donnée. Une requête réseau silencieuse et optionnelle vers l'API publique [Frankfurter (BCE)](https://www.frankfurter.app/) actualise les taux de change toutes les 24 heures, avec repli immédiat sur les taux embarqués si vous êtes hors connexion.

---

## Installation (Android)

1. Téléchargez le dernier fichier `.apk` depuis la page des [Releases GitHub](https://github.com/Tacosknight/Ardoise-Lite/releases/latest).
2. Ouvrez le fichier sur votre appareil Android (`arm64-v8a`) et autorisez l'installation depuis cette source si demandé.

Identifiant du paquet : `app.ardoise.lite`.

---

## Fonctionnalités

| Domaine | Capacités |
| :--- | :--- |
| **Calcul & Saisie** | Calculatrice intégrée (`+`, `−`, `×`, `÷`, `=`) avec aperçu en direct tout en conservant le pavé numérique natif. |
| **Multi-devises** | 20 devises de voyage supportées, conversion automatique selon les taux BCE en cache ou un taux ajusté manuellement par dépense. |
| **Payeurs & Répartition** | Payeur unique ou multiple ; répartition à parts égales, par montants exacts (y compris en devise étrangère) ou par parts pondérées. |
| **Règlements** | Calcul du nombre minimal de virements (« Tout régler »), suivi des remboursements enregistrés et partage du récapitulatif en texte brut. |
| **Récurrences** | Génération automatique hors-ligne des charges hebdomadaires, bimensuelles, mensuelles ou annuelles. |
| **Statistiques** | Catégorisation automatique selon le libellé, filtrage par période (`Tout`, `30 jours`, `7 jours`), évolution et part réelle par membre. |
| **Portabilité** | Export CSV par groupe et sauvegarde / restauration complète de la base locale au format JSON (`v1` à `v5`). |

---

## Stack technique

| Couche | Technologie |
| :--- | :--- |
| **Interface & Navigation** | Expo (`expo-router`), React Native, TypeScript, NativeWind (Tailwind CSS) |
| **Persistance locale** | `expo-sqlite` avec migrations SQL versionnées |
| **Taux de change** | Taux embarqués + rafraîchissement optionnel via [Frankfurter](https://www.frankfurter.app/) |
| **Tests** | Jest (`ts-jest`) |

---

## Architecture du projet

```text
Ardoise-Lite/
├── app/                          # Écrans Expo Router
│   ├── _layout.tsx               # Initialisation SQLite, polices et récurrences
│   ├── index.tsx                 # Accueil : liste des groupes et soldes
│   ├── onboarding.tsx            # Tutoriel interactif de bienvenue
│   ├── settings.tsx              # Préférences, sauvegarde JSON et données d'exemple
│   └── group/                    # Création, détail, dépenses, stats, récurrences, règlement
├── src/
│   ├── domain/                   # Logique métier pure et tests unitaires
│   │   ├── balance.ts            # Calcul des soldes et simplification des dettes
│   │   ├── calculator.ts         # Évaluateur d'expressions arithmétiques
│   │   ├── categories.ts         # Catégories et détection par mots-clés
│   │   ├── currency.ts           # Conversions multi-devises en unités mineures
│   │   ├── recurrence.ts         # Calcul des échéances récurrentes
│   │   ├── settlementShare.ts    # Formatage du récapitulatif texte
│   │   └── stats.ts              # Agrégats par période, catégorie et membre
│   ├── db/                       # Client SQLite, migrations et dépôts de données
│   ├── services/                 # Exports CSV, sauvegarde/restauration JSON, taux Frankfurter
│   ├── components/               # Composants UI réutilisables
│   └── theme/                    # Palette et jetons typographiques
└── scripts/
    └── bump-version.mjs          # Mise à jour SemVer (package.json + app.json)
```

---

## Développement local

### Prérequis

- **Node.js** `20+` (recommandé : `22`) et **npm**
- **Expo Go** ou un émulateur Android / iOS pour tester sur appareil

### Installation et commandes

```bash
git clone https://github.com/Tacosknight/Ardoise-Lite.git
cd Ardoise-Lite
npm install
```

| Commande | Description |
| :--- | :--- |
| `npm start` | Démarre le serveur de développement Expo (`--android`, `--ios`, `--web` disponibles). |
| `npm run typecheck` | Vérifie le typage TypeScript strict (`tsc --noEmit`). |
| `npm test` | Exécute l'ensemble des tests unitaires et d'intégration Jest. |
| `npm run bump -- 1.5.2` | Met à jour la version dans `package.json` et `app.json`, puis lance les vérifications. |

> [!TIP]
> Après un `git clone` tout neuf, les fichiers générés `expo-env.d.ts` et `.expo/types/` (ignorés par Git) sont créés automatiquement au premier `npm start`. Pour exécuter uniquement `npm run typecheck` sans démarrer le bundler, générez-les au préalable avec :
> ```bash
> npx expo customize tsconfig.json && git checkout -- tsconfig.json
> ```

### Compiler un APK Android (EAS Build)

```bash
npx eas init       # Associe le projet à votre compte Expo / EAS
npm run build:apk  # Génère un APK Android (profil preview, arm64-v8a)
```
