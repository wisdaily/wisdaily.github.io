# Wisdaily

Une page de culture générale à ouvrir chaque jour : des infos courtes avec leurs sources, un quiz et un classement entre amis.

- `docs/` : la page publiée. L'édition du jour est dans `docs/edition.json`, celle de la veille dans `docs/hier.json`. `docs/secours.json` prend sa place à 7 h 50 si l'édition du matin n'est pas sortie.
- `PROMPT-edition.md` : la consigne pour rédiger l'édition.

## En local

    node scripts/serveur.mjs

Puis ouvrir http://localhost:4173.

## Vérifier

    node scripts/verifier.mjs
    node --test tests/*.test.mjs

## Mise en ligne (Cloudflare Pages)

Le site est https://wisdaily.pages.dev. Cloudflare publie le dossier `docs` à chaque envoi sur `main`, sans commande de construction (projet `wisdaily`).
