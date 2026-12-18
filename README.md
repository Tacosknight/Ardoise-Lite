# Ardoise Lite

[![CI](https://github.com/Tacosknight/Ardoise-Lite/actions/workflows/ci.yml/badge.svg)](https://github.com/Tacosknight/Ardoise-Lite/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Tacosknight/Ardoise-Lite)](https://github.com/Tacosknight/Ardoise-Lite/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-C9A96E.svg)](./LICENSE)

Application mobile open-source de partage de dépenses entre amis — **100 % locale**, sans compte, sans serveur ni publicité.

## Téléchargement (Android)

Téléchargez la dernière version APK prête à installer depuis la page des [Releases GitHub](https://github.com/Tacosknight/Ardoise-Lite/releases/latest).

## Fonctionnalités

- **100 % hors-ligne & privé** : toutes les données restent sur votre appareil dans une base SQLite locale (`expo-sqlite`), avec calcul exact des soldes en unités mineures entières.
- **Multi-devises par dépense** : 20 devises de voyage supportées, taux de change embarqués hors-ligne, mise à jour silencieuse optionnelle via l’API publique [Frankfurter (BCE)](https://www.frankfurter.app/) et ajustement manuel du taux.
- **Calculatrice rapide intégrée** : barre d’opérateurs (`+`, `−`, `×`, `÷`, `=`) avec aperçu en direct tout en conservant le pavé numérique natif.
- **Payeurs multiples & répartition flexible** : un ou plusieurs payeurs, parts égales, montants exacts (y compris en devise étrangère) ou parts pondérées.
- **Catégories & statistiques** : détection automatique de catégorie selon le libellé, filtres rapides, évolution quotidienne et part réelle par personne.
- **Dépenses récurrentes** : programmation hebdomadaire, bimensuelle, mensuelle ou annuelle générée automatiquement en local.
- **Règlement simplifié & partage** : calcul automatique du nombre minimal de virements (« Tout régler »), suivi des remboursements et partage du récapitulatif texte.
- **Exports & sauvegardes** : export CSV par groupe et sauvegarde/restauration complète au format JSON.

## Stack technique

- **Mobile** : Expo (`expo-router`), React Native, TypeScript, NativeWind (Tailwind CSS)
- **Base locale** : `expo-sqlite` (migrations versionnées)
- **Taux de change (optionnel)** : API publique Frankfurter (BCE) avec repli immédiat sur les taux embarqués
- **Tests** : Jest (`ts-jest`)

## Démarrage rapide

```bash
npm install
npm start          # Lancer Expo
npm test           # Exécuter les tests unitaires (Jest)
npm run typecheck  # Vérifier le typage TypeScript
```

Pour compiler votre propre APK Android avec EAS Build :

```bash
npx eas init       # Lier à votre propre compte Expo/EAS
npm run build:apk  # Générer un APK Android (profil preview)
```

## Licence

Distribué sous licence [MIT](./LICENSE).
