# Regio trainer

Oefen per land welke regio bij een GeoGuessr-meta hoort, zoals netnummers, wegnummers en landschappen.

- `site/`: de trainer zelf (`index.html`) met de kaarten en foto's per land in `countries/`
- `tools/`: de definitie per land en de scripts die de kaarten bouwen, zie [tools/README.md](tools/README.md)
- `concept/`: de versie met de zoomanimatie, nog niet in gebruik
- `voorbeeld/`: voorbeeldkaartjes van gebieden

Online oefenen: https://laladebadkuip.github.io/regio-trainer/ (wordt bij elke push naar `main` met wijzigingen in `site/` bijgewerkt)

Lokaal openen:

```bash
python3 -m http.server -d site 8000
```

Ga daarna naar http://localhost:8000.

Een deel van de foto's komt van Plonk It.
