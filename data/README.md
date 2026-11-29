# Archive football 2017–2018

Le CSV `wyscout-2017-18.csv` agrège les événements par équipe et par match pour les cinq championnats nationaux. Il conserve les identifiants d’origine. Les corners comptent les événements « Corner ». Les fautes comptent tous les événements classés « Foul » par Wyscout pendant les deux mi-temps. Les moyennes publiques de COTEGO sont calculées à partir de ces lignes.

Source : Luca Pappalardo et Emanuele Massucco, *Soccer match event dataset*, données collectées par Wyscout et agrégées par COTEGO. [Publication Figshare](https://doi.org/10.6084/m9.figshare.c.4415000.v5) · [Licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

L’importateur `scripts/import-wyscout.py` attend les archives officielles de [Matches](https://doi.org/10.6084/m9.figshare.7770422.v1) puis d’[Events](https://doi.org/10.6084/m9.figshare.7770599.v1) et vérifie leurs sommes de contrôle.

`node scripts/backtest-wyscout.mjs` compare le modèle de résultat 1/N/2 aux fréquences récentes du championnat. Chaque prévision utilise au plus 80 résultats de jours antérieurs. Les corners et les fautes sont disponibles comme repères historiques et ne sont pas actuellement utilisés par le modèle.
