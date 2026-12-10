# Data Licensing & Reuse Policy

## The rule

GeoSource does not classify a source as "free for everything" simply because a page or API is publicly reachable. Three independent questions must be answered:

1. **Access:** can the data be viewed, queried or downloaded without payment?
2. **License:** what copying, modification, redistribution and commercial-use rights are granted?
3. **Attribution:** what credit, citation, logo, source link or share-alike condition is required?

## Access labels used by the catalogue

- **تنزيل:** the publisher exposes downloadable files or a download workflow.
- **بوابة:** search/preview/catalogue portal; the user must select an area, product or date.
- **API:** machine-readable service; may require a key, account, quota or payment above free limits.
- **عرض:** a visualization service. It is not automatically a downloadable source dataset.
- **طلب بيانات:** the provider requires a request, institutional contact or approval.

These labels describe the path to the data, not the license.

## License groups

| License / terms | Practical implication |
|---|---|
| Public Domain | Broad reuse; still preserve scientific citation where requested |
| CC0 | Broad reuse; no attribution condition under CC0, but citation is good research practice |
| CC BY 4.0 | Reuse and commercial use generally allowed with attribution and indication of changes |
| ODbL 1.0 | Database rights; attribution and share-alike conditions may apply to adapted databases |
| CDLA Permissive 2.0 | Permissive data license; follow notice/attribution terms |
| CC BY-NC / non-commercial | Do not include in commercial products or paid client delivery without permission |
| Provider-specific / unknown | Do not assume commercial reuse or redistribution; inspect terms and seek permission |

## High-risk interpretations to avoid

- **Esri World Imagery:** a basemap service is for display under Esri terms; it is not an open archive of downloadable original imagery. Do not scrape tiles or redistribute cached tiles without explicit permission.
- **GADM:** data are available for academic and non-commercial use; redistribution and commercial use require permission.
- **Google Earth Engine:** free eligibility depends on user and activity; commercial and government operational use may be charged. A free analysis platform does not automatically make every ingested dataset freely redistributable.
- **Open-Meteo:** free API is directed at open-source/non-commercial use under its published terms; production commercial use needs an appropriate paid arrangement.
- **WorldPop / HDX / GBIF / GFW:** a portal can contain multiple datasets with different licenses. Inspect the individual data record.
- **WorldClim / CHELSA / SoilGrids / national maps:** examine each product's own license, date and technical documentation.
- **High-resolution commercial imagery:** access to a visual tile does not grant the right to bulk download the underlying imagery.

## Required fields before a source is marked ready

- Legal name of publisher and canonical landing page.
- Exact collection / product / version when known.
- License name and link to terms.
- Commercial-use status: `allowed`, `not_allowed`, `permission_required`, `unknown`.
- Redistribution status: `allowed`, `restricted`, `permission_required`, `unknown`.
- Attribution / citation statement.
- Registration, API key and quota requirements.
- Date checked and person/team who checked it.
- Evidence URL (publisher license page, metadata or data record).

## Operational policy for GeoSource

1. Link users to original sources rather than mirroring provider datasets.
2. Store external license text and provider metadata with a timestamp; do not silently overwrite an old license state.
3. For unknown rights, mark the source as "راجع شروط المنتج" and block automated redistribution.
4. Before any commercial integration, conduct a product-level license review.
5. Preserve scientific citations and source lineage even when reuse is legally permissive.
6. Allow a provider to request correction/removal of incorrect catalogue metadata.
