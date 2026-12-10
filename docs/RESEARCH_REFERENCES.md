# Research References & Editorial Notes

Official and primary publisher references used to shape the initial catalogue. The product landing page should remain the canonical destination in each source record; this file captures selected evidence for key technical and access claims.

## Satellite imagery and land cover

- Copernicus Data Space Browser documentation: https://documentation.dataspace.copernicus.eu/Applications/Browser.html
- Copernicus Data Space APIs (STAC, OData, openEO, Sentinel Hub): https://dataspace.copernicus.eu/analyse/apis
- USGS Landsat data access and no-cost policy: https://www.usgs.gov/landsat-missions/landsat-data-access
- USGS Landsat Collection 2: https://www.usgs.gov/landsat-missions/landsat-collection-2
- ESA WorldCover download, 10m COGs and CC BY 4.0 license: https://esa-worldcover.org/en/data-access
- Dynamic World dataset description and current temporal coverage: https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_DYNAMICWORLD_V1
- Esri World Imagery description and source compilation: https://www.esri.com/content/dam/esri_content_doc/da/arcgis_data_appliance_2025_raster_services_help.pdf
- Esri World Imagery Wayback discovery / archived basemap releases: https://www.esri.com/arcgis-blog/products/arcgis-living-atlas/imagery/create-more-with-world-imagery-wayback

## Elevation, terrain and bathymetry

- Copernicus DEM collections: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
- Copernicus DEM API access notes for GLO-30/GLO-90: https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM.html
- JAXA AW3D30 dataset landing page: https://eolp.jaxa.jp/research/ALOS_Global_DSM_dataset.html
- OpenTopography data-access tiers: https://www.opentopography.org/start
- GEBCO_2026 grid, formats and public-domain use: https://www.gebco.net/data-products/gridded-bathymetry-data

## Population, boundaries and buildings

- WorldPop catalogue: https://www.worldpop.org/datacatalog/
- GHSL datasets and download wizard: https://human-settlement.emergency.copernicus.eu/datasets.php
- geoBoundaries API, releases and license distinctions: https://www.geoboundaries.org/api
- Natural Earth public-domain terms: https://www.naturalearthdata.com/about/terms-of-use/
- GADM non-commercial and redistribution restrictions: https://www.gadm.org/license.html
- Geofabrik OSM extracts and ODbL terms: https://www.geofabrik.de/en/data/download.html
- Microsoft Global ML Building Footprints and CDLA Permissive 2.0: https://github.com/microsoft/GlobalMLBuildingFootprints

## Climate, rainfall and weather

- CHIRPS v3, 0.05° resolution and 60°N–60°S coverage: https://www.chc.ucsb.edu/data/chirps3
- CHIRPS v3 preliminary and final product schedule: https://www.chc.ucsb.edu/data/chirps3
- NASA GPM IMERG: https://gpm.nasa.gov/data/imerg
- NOAA NCEI APIs and geospatial services: https://www.ncei.noaa.gov/cdo-web/webservices
- Meteostat data, source aggregation and CC BY 4.0: https://meteostat.net/docs/license
- Open-Meteo free non-commercial access statement: https://github.com/open-meteo/open-meteo
- CHELSA temporal coverage by product: https://www.chelsa-climate.org/datasets

## Soils, geology, water, agriculture and hazards

- SoilGrids current service status and alternative download guidance: https://isric.org/explore/soilgrids/
- Macrostrat API and CC BY 4.0: https://web.development.svc.macrostrat.org/docs/data-services
- HydroSHEDS download products: https://www.hydrosheds.org/hydrosheds-core-downloads
- FAO WaPOR API access and data levels: https://www.fao.org/in-action/remote-sensing-for-water-productivity/wapor-data-access/en
- FAO WaPOR global/continental/sub-national data coverage: https://www.fao.org/in-action/remote-sensing-for-water-productivity/wapor-data/en
- NASA FIRMS active fire feeds and formats: https://firms.modaps.eosdis.nasa.gov/content/active_fire/
- USGS earthquake API: https://earthquake.usgs.gov/fdsnws/event/1/USGS
- OpenAQ API documentation: https://docs.openaq.org/about/about

## Egypt sources

- CAPMAS National Data Archive (current page reports 631 datasets): https://www.censusinfo.capmas.gov.eg/en/index.php/home
- Egypt Geodata Portal / EMRA: https://tgeodata.emra.gov.eg/en
- EMRA Geological Maps: https://emra.gov.eg/ca/geological-maps
- OCHA COD-AB Egypt (source attribution to CAPMAS is stated in the dataset documentation): https://data.humdata.org/dataset/cod-ab-egy

## Important editorial decisions

1. The catalogue says **World Imagery** is a display/reference basemap, not an open package of original high-resolution imagery. Esri's documentation describes a compilation of commercial satellite/aerial sources and GIS-community imagery; product terms vary by use.
2. ESA WorldCover maps for 2020 and 2021 were built using different algorithm versions. Direct class-change analysis needs extra caution.
3. GHSL is a family of products. The resolution depends on the selected population/built-up product, epoch and projection.
4. SoilGrids REST API was reported temporarily paused on its official page during this review. The catalogue does not present it as a dependable production API.
5. CHIRPS v3 is the recommended current rainfall branch; CHIRPS v2 production is scheduled to end after December 2026 according to the Climate Hazards Center.
6. WaPOR product levels, spatial coverage and available time ranges differ. Current FAO pages list level 1 global (300m), level 2 Africa/Near East (100m) and selected level 3 areas (20m); the catalogue instructs users to verify the current data catalogue for local coverage and whether a pilot area still receives updates.
7. All licensing metadata in the first catalogue is an initial source-selection note, not a legal opinion. The exact product/version page governs reuse.

## Additional gazetteer, conservation, land-cover and water-risk sources

- GeoNames worldwide gazetteer, downloadable daily files and services: https://www.geonames.org/export/
- Protected Planet / WDPA data and legal terms: https://www.protectedplanet.net/en/thematic-areas/wdpa and https://www.protectedplanet.net/en/legal
- Copernicus Global Dynamic Land Cover product: https://land.copernicus.eu/en/products/global-dynamic-land-cover
- WRI Aqueduct water-risk data and download: https://www.wri.org/aqueduct and https://www.wri.org/aqueduct/data-download
- Drought.gov global data, maps and tools: https://www.drought.gov/data-maps-tools
