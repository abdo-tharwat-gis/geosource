# Egypt Research References — verified source notes

Review date: 10 December 2026. The links below are source/metadata evidence for the Egyptian expansion. A source's presence here does not imply a public reuse license or direct downloadable GIS package.

## Survey / topography / GNSS
- Egyptian Survey Authority — Topographic Map Index (May 2014): https://www.esa.gov.eg/files/Topographic_Maps.pdf — the index states 202 digital GIS sheets at 1:50,000, covering the Delta and Nile Valley to Aswan, with contours, spot heights, roads, rail, water, settlements, boundaries and land use; check exact coverage and current product availability before ordering.
- ESA map services: https://www.esa.gov.eg/services.aspx — paper maps, digital maps, historical maps, topographic map creation and coordinate certificates.
- ESA historical maps: https://www.esa.gov.eg/historical_maps.aspx — city, zemam, transportation, Thebes antiquities, original Cairo/Alexandria maps and historical collections.
- MWRI / Egyptian General Survey Authority — permanent GNSS stations: https://www.mwri.gov.eg/mwri2/?lang=en&page_id=33317 — page describes 42 permanent GNSS stations and under-3-cm horizontal accuracy; RINEX/NTRIP access not confirmed.

## Census and demographic data
- CAPMAS census catalogue: https://metadata.capmas.gov.eg/en/index.php/catalog/Population_Census — General Census for Population, Housing and Establishments 2017 entry; shows licensed data files.
- CAPMAS Arabic census 2017 study: https://censusinfo.capmas.gov.eg/Metadata-ar-v4.2/index.php/catalog/Census2017
- NYU / East View Shyakha-Qurya demographic indicators 2017: https://geo.nyu.edu/catalog/nyu-2451-63564 — 5,890 polygons and 97 variables in source description; access rights restricted; legacy SDR discontinued Sep 7 2026 and records transition to UltraViolet / GeoBlacklight.
- NYU Egypt Census geodatabase: https://geo.nyu.edu/catalog/nyu-2451-63574 — restricted to NYU community in record text; do not redistribute.
- HDX COD-PS Egypt: https://data.humdata.org/dataset/cod-ps-egy — age/sex disaggregated subnational estimates/statistics, reference year 2016, CSV/XLSX and P-code joins; CC BY 3.0 IGO per reviewed third-party catalogue.
- HDX high resolution population density maps Egypt: https://data.humdata.org/dataset/highresolutionpopulationdensitymaps-egy — modelled population raster about 30 m according to catalogue summary; distinguish from census counts.

## Weather and climate
- EMA official site: https://www.ema.gov.eg/
- EEAA 2023 guidance, page 27: https://www.eeaa.gov.eg/Uploads/Topics/Files/20231122103548302.pdf — identifies EMA archives of airport, climate station, buoy and special-study meteorological data; hourly elements include wind speed/direction, dry-bulb temperature, relative humidity and station pressure; says fees apply and requests can be delivered as column text or Excel.
- ACMAD/CPC-Unified Egypt station directory: https://acmad.org/rcc/data/cpc-unified/egypt/ — station chooser for daily rainfall CSV with station location/coverage information; station completeness must be QA checked.
- NOAA GHCNd: https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily — >100,000 stations in 180 countries; daily files and metadata; Egyptian coverage varies by station and element.
- HDX/WFP subnational rainfall: https://data.humdata.org/dataset/egy-rainfall-subnational — dekadal CHIRPS totals/anomalies aggregated by administrative unit from 1981 per reviewed catalogue.

## Water / remote sensing / agriculture / environment
- MWRI ArcGIS Portal: https://geoportal.mwri.gov.eg/portal/home/ and services https://geoportal.mwri.gov.eg/server/rest/services — public portal-level endpoint; validate every individual service's access and terms.
- National Water Research Center GIS Unit: https://www.nwrc-egypt.org/nwrc/specialgisen.html — describes GIS work on Egypt's water map including irrigation/drainage systems, pump stations and barrages; no open download found on the page.
- NARSS aerial mapping: https://narss.sci.eg/division/aviation-and-aerial-photography — official division description includes large-scale maps, aerial photography, DEM/DTM, LiDAR and point cloud outputs.
- NARSS crop/soil mapping project: https://www.narss.sci.eg/news/dr-islam-abu-al-magd-reviews-a-number-of-projects-implemented-by-the-national-authority-for-remote-sensing-and-space-sciences — official report describes winter 2023/2024 and summer 2024 crop maps, soil databases, productivity and suitability outputs.
- EEAA Protected Areas Map: https://www.eeaa.gov.eg/Topics/85/36/64/Details — page states 31 designated reserves through 2025 and lists maps/attachments.
- EMRA Geological Maps: https://emra.gov.eg/ca/geological-maps — authority responsible for geological maps of Egypt at varied scales.
- EMRA Geodata Portal: https://tgeodata.emra.gov.eg/en — catalogue, browse and data requests.
- iSDAsoil: https://www.isda-africa.com/isdasoil/ — African 30 m predictive soil properties, free API, 20+ variables; product is modelled, not field survey.
- Arab Development Portal Egypt Geospatial: https://data.arabdevelopmentportal.org/country/egy/geospatial — multi-provider map-service catalogue including land cover, river basins, aquifers, lakes, rivers, waterways, dams and contours.

## Map libraries / historical cartography
- CEDEJ Cartothèque: https://www.cedejcarto.org/Info/About — 5,000+ maps, 71 series, 1:500–1:1,000,000; research use; commercial use prohibited per CEDEJ page.
- IFAO Cartothèque: https://www.ifao.egnet.net/archives-scientifiques/cartotheque/ — 3,000+ maps; cadastral and topographic scale series; consult by prior arrangement.
- AUC Map Collection: https://library.aucegypt.edu/rare-books-special-collections/collections/maps — 5,000+ maps with historical atlases, topographic and cadastral series; selected digital materials.
- Centre d'Études Alexandrines: https://www.cealex.org/documentary-resources/map-collection/ — 2,000+ maps/plans from 16th–21st centuries; appointment required and catalogue forthcoming.
- EGYLandscape: https://egylandscape.huma-num.fr/map.html — research mapping and historic geography tools; verify individual layer metadata and licenses.

## Verification and use notes
- The source is classed as `Request` where the publisher describes a data product but no public download was verified.
- The source is classed as `Viewer` where there is a catalogue or map viewer but no full open GIS download is established.
- `Download` and `API` still require per-product license checks; accessibility is not the same as permission to redistribute.
- No full-country public cadastral parcel/ownership layer was identified during this research pass.


## Agriculture / crops / buildings / hydrography
- Ministry of Agriculture crop map: https://www.agri.gov.eg/map — official interactive map under Economic Affairs Sector; choose governorate for details; the page does not confirm public GIS download.
- Ministry of Agriculture databases: https://www.agri.gov.eg/databases — lists agricultural censuses, plant production, crop structure, food balance, livestock, poultry, fishery/food processing and external trade databases.
- FAO Egypt crop type mapping: https://www.fao.org/agroinformatics/training-and-resources/data-sets/data-set-detail/new-crop-type-mapping-data-for-egypt/en — published 4 Aug 2026; three selected areas (Zankalon, Sidi Ghazi, Mallawi); 2023/24 seasonal mapping from Sentinel-2 and field validation.
- FEWS NET Egypt Data Book: https://help.fews.net/fde/v3/egypt-data-book — updated January 2026; describes subnational crop data with governorate, markaz/district and village reporting units, winter/summer/nili seasons; produced with IFPRI and JRC/HarvestStat MENA.
- Strategic crops ArcGIS FeatureServer: https://services3.arcgis.com/t6lYS2Pmd8iVx1fy/ArcGIS/rest/services/Agriculture_strategic_crops/FeatureServer — service description states governorate-level cultivated area in feddans and production in tons, with CAPMAS as data source; verify host, years and reuse rights.
- NARSS hydrogeological atlas projects: https://narss.sci.eg/project/Water-and-Land and https://narss.sci.eg/division/Engineering-Applications-and-Water-Resources — project descriptions include groundwater level, salinity, hydrogeological units and withdrawal/well data in selected regions; digital file availability not confirmed.
- Egyptian Navy Hydrographic Department chart folio: https://www.enhd.gov.eg/int-charts/ — official paper nautical chart producer and catalogue for Mediterranean and Red Sea folios, ports and approaches; consult current editions and Notices to Mariners.
- NUCA community boundary extract: https://github.com/keltokhy/Egypt_NUCA — repository describes 61 polygons derived from a layer named `حدود_القرار_الجمهورى_للمدينة` in the NUCA investor portal; community-derived, not an official NUCA publication; no open reuse license confirmed.
- Google Open Buildings V3: https://sites.research.google/open-buildings/ and https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings_v3_polygons — Egypt appears in country coverage list; building polygons, confidence and Plus Code; inference May 2023; Google Research offers CC BY 4.0 or ODbL 1.0 (choose one); the Earth Engine catalogue lists CC BY 4.0. Check attribution and redistribution conditions before re-hosting.
