# Source Selection Matrix

Use this as a quick decision aid. Exact choice depends on the study's AOI, date range, target scale, class definitions, validation data and license.

| Research task | Recommended primary stack | Cross-check / supporting data | Avoid this mistake |
|---|---|---|---|
| Land-cover classification | Sentinel-2 L2A via Copernicus Data Space | ESA WorldCover; Dynamic World; Landsat | Treating an existing global classification as ground truth |
| Multi-decade land-cover change | Landsat Collection 2 Level-2 | Sentinel-2 for recent detail; MODIS for temporal context | Comparing unlike seasons, sensors or algorithms without harmonization |
| NDVI / vegetation condition | Sentinel-2 L2A or Landsat Surface Reflectance | MODIS time series; WaPOR agriculture products | Using unmasked clouds/shadows or confusing NDVI with biomass directly |
| Land Surface Temperature | Landsat Collection 2 Surface Temperature | MODIS LST and ERA5 as broad context | Calling air temperature from a weather model "satellite LST" |
| Elevation / slope / watershed | Copernicus DEM or SRTM | ALOS AW3D30; HydroSHEDS; OpenTopography LiDAR if local | Assuming DEM is bare-earth DTM; inspect DSM/DTM semantics |
| Population density | CAPMAS totals + GHSL or WorldPop gridded estimates | GPW for broad comparison | Describing modeled population cells as enumerated census counts |
| Urban expansion | Landsat/Sentinel-2 + GHSL | Overture / Microsoft building footprints / OSM | Treating automatic building polygons as cadastral parcel boundaries |
| Rainfall / drought | CHIRPS v3 | GPM IMERG; ERA5; local station data | Mixing daily/monthly units, versions or grid calendars |
| Climate normals / scenarios | WorldClim / CHELSA | ERA5 historical reanalysis | Calling a climate normal a current forecast |
| Solar / wind / meteorological variables | NASA POWER | ERA5; Meteostat / national stations | Ignoring the difference between modeled grid data and station observations |
| Irrigation / evapotranspiration | FAO WaPOR | Sentinel-2/Landsat; CHIRPS; ERA5 | Combining WaPOR levels without confirming resolution and coverage |
| River networks / catchments | HydroSHEDS | OSM hydrography; national hydrology | Assuming mapped river lines mean current measured flow |
| Surface-water history | JRC Global Surface Water | Sentinel-2 recent imagery | Treating the historical 1984–2021 series as current observation |
| Geology in Egypt | EMRA source maps | Macrostrat / OneGeology for context | Treating a global generalized layer as the official detailed map |
| Coastal / marine | Copernicus Marine + GEBCO | Local hydrographic survey when available | Treating 15-arcsecond GEBCO cells as uniformly measured high-resolution bathymetry |
| Roads / buildings / POI | OSM / Geofabrik | Overture; Microsoft building footprints | Assuming complete national coverage or positional survey accuracy |
| Active fires | NASA FIRMS VIIRS 375m | MODIS; Landsat burned-area products | Treating a hotspot detection as a complete fire perimeter |
| Air quality | OpenAQ station readings | National monitoring network; reanalysis/model products | Interpolating sparse stations as if measured continuously |
| Place names / geocoding | GeoNames | National gazetteers and official address sources | Treating gazetteer points as cadastral addresses or authoritative admin limits |
| Protected areas | Protected Planet / WDPA | National environment authority layers | Assuming global polygons are the current legal boundary without local verification |
| Water stress / water risk | WRI Aqueduct | FAO WaPOR, HydroSHEDS, national water data | Treating composite risk scores as direct measurements at a site |
| Drought monitoring | CHIRPS v3 + Drought.gov indicators | ERA5, GPM IMERG, GRACE-related indicators, station data | Mixing drought indices with unlike baselines and temporal windows |
