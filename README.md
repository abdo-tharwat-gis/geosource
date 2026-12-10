# GeoSource — GIS Data Gateway & Satellite Workbench

**بوابة عربية لاكتشاف مصادر البيانات الجغرافية، وبداية محرك تنزيل ومعالجة مرئيات فضائية.**

GeoSource تجمع كتالوج المصادر الجغرافية (98 مصدرًا في النسخة الحالية) وتضيف مساحة عمل فعلية للبحث عن مرئيات Sentinel‑2 L2A وقصها على منطقة الدراسة ثم تنزيلها كملف GeoTIFF متعدد الباندات.

## الموجود في الإصدار 0.4.0

### مكتبة المصادر
- واجهة عربية RTL متجاوبة، مع كتالوج المصادر الجغرافية والاستشعار عن بُعد.
- 98 مصدرًا ضمن 16 مجالًا، مع قسم مصر وفهرس 55 محطة CPC وفق المراجعة المصدرية السابقة.
- بحث وفلاتر ومفضلة وتفاصيل المصدر والتغطية والدقة والصيغ والتسجيل والترخيص.

### Satellite Data Workbench
- خريطة لرسم AOI بمستطيل أو Polygon، أو استيراد GeoJSON Polygon/MultiPolygon.
- بحث حقيقي عبر STAC في Earth Search عن Sentinel‑2 L2A حسب تقاطع منطقة الدراسة والفترة الزمنية.
- فلترة نسبة السحب وترتيب المرئيات حسب أقل غطاء سحابي أولًا.
- بطاقات المشاهد، التاريخ، Cloud Cover، Tile/Platform، ومعاينة عندما يوفرها عنصر STAC.
- اختيار الباندات المتاحة في المشهد، ودقة إخراج 10/20/60 متر، ونظام الإحداثيات.
- محرك Rasterio/GDAL يقرأ COGs من S3 عبر HTTP range، يعيد الإسقاط/العينة، يطبق AOI mask، ويخرج GeoTIFF مضغوطًا متعدد الباندات.
- Download Manager لمتابعة مراحل المعالجة، الإلغاء التعاوني، وتنزيل الملف النهائي مباشرة.
- خدمة FastAPI ووكيل Node محلي، مع خيار نشر API منفصل ووظيفة Proxy لـ Cloudflare Pages.

> **نطاق الدعم الفعلي:** Sentinel‑2 L2A عبر مجموعة COG العامة في Earth Search. Sentinel‑1 وLandsat وCopernicus Data Space ليست موصلات تنزيل مكتملة في هذا الإصدار؛ لا تظهر كمدعومة إلا بعد تفعيل محركها واختباره.

## التشغيل المحلي

المتطلبات:
- Node.js 18 أو أحدث.
- Python 3.10 أو أحدث (3.11/3.12 موصى به).
- اتصال إنترنت من جهاز تشغيل الـBackend إلى Earth Search وأصول COG العامة في AWS.

ثبّت متطلبات Python مرة واحدة:

```bash
python -m pip install -r requirements.txt
```

ثم:

```bash
npm start
```

افتح:

```text
http://localhost:4173
```

صفحة محرك المرئيات مباشرة:

```text
http://localhost:4173/workbench.html
```

`npm start` يشغّل خادم Node ويبدأ Uvicorn تلقائيًا على `127.0.0.1:8000`، ويحوّل `/api/v1/*` إلى خدمة Python. وثائق الـAPI أثناء التطوير:

```text
http://127.0.0.1:8000/docs
```

### تشغيل الخدمتين منفصلتين

```bash
npm run start:api
npm run start:web
```

### Windows

1. ثبّت Node.js وPython.
2. من مجلد المشروع نفّذ `python -m pip install -r requirements.txt`.
3. شغّل `start.bat` أو `npm start`.
4. افتح `http://localhost:4173/workbench.html`.

## الاختبارات المحلية

```bash
python -m pytest -q
node --check server.mjs
node --check assets/workbench.js
```

مجموعة الاختبارات الحالية تختبر التحقق من AOI، تقدير الإخراج، قصّ GeoTIFF اصطناعي محليًا، الأنواع الرقمية المختلطة، بيانات ميتاداتا الباندات، موصل STAC بشكل محلي، وعقود API باستخدام بيانات Mock. لا تعتبر هذه الاختبارات بديلًا عن تجربة اتصال حقيقي بمزود البيانات.

## API الأساسي

| Method | Endpoint | الاستخدام |
|---|---|---|
| GET | `/api/v1/health` | حالة محرك المعالجة |
| GET | `/api/v1/capabilities` | ما الذي يدعمه كل مزود |
| POST | `/api/v1/discovery/search` | البحث المكاني والزمني في STAC |
| GET | `/api/v1/items/{item_id}` | بيانات المشهد المخزّن مؤقتًا |
| POST | `/api/v1/processing/estimate` | تقدير المساحة وعدد البكسلات |
| POST | `/api/v1/items/{item_id}/download` | بدء قصّ وتنزيل المرئية |
| GET | `/api/v1/jobs` | قائمة مهام التنزيل الحديثة |
| GET | `/api/v1/jobs/{job_id}` | حالة المهمة والتقدم المرحلي |
| POST | `/api/v1/jobs/{job_id}/cancel` | طلب إلغاء المهمة |
| GET | `/api/v1/jobs/{job_id}/download` | تنزيل ملف GeoTIFF النهائي |

تفاصيل الـAPI وخيارات النشر وحدود النسخة موضحة في `docs/DATA_WORKBENCH.md`.

## حدود التنفيذ الحالية

- المهمة الحالية تقص **مشهدًا واحدًا** في كل Job؛ لا يوجد Mosaic بين مشاهد أو تركيب زمني.
- لا يوجد حاليًا cloud masking، أو NDVI/NDBI، أو تصنيف، أو معالجة Sentinel‑1، أو تنزيل Landsat/DEM من داخل المحرك.
- ملف الناتج GeoTIFF tiled وDeflate-compressed؛ لا ندّعي أنه COG في هذه النسخة.
- بيانات البحث وحالة الـJobs محفوظة في ذاكرة عملية الـAPI. التشغيل الحالي يتطلب Worker واحدًا؛ تشغيل عدة Workers يحتاج Redis/قاعدة بيانات.
- حد الإخراج الافتراضي 50 مليون بكسل لكل شبكة معالجة. يمكن تغييره عبر متغير البيئة `GEOSOURCE_MAX_OUTPUT_PIXELS`.
- الاتصال الحي بمزود Earth Search وقراءة COG لم يُختبرا من بيئة البناء الحالية لعدم توفر اتصال إنترنت خارجي فيها. اختبارات المعالجة الآلية تستخدم GeoTIFF محليًا اصطناعيًا، لذلك يلزم Smoke Test من بيئة نشر متصلة قبل الاعتماد الإنتاجي.

## النشر

### Docker

```bash
docker compose up --build
```

يبدأ API Python وخادم الويب، ويُحفظ مجلد البيانات المشتقة في Volume.

### Cloudflare Pages + API خارجي

Cloudflare Pages مناسب لاستضافة الواجهة وProxy خفيف، لكنه ليس مكان تشغيل GDAL/Rasterio لملفات Raster الكبيرة. انشر الـAPI باستخدام `Dockerfile` على استضافة Python تدعم التخزين المستمر، ثم أضف متغير Cloudflare Pages:

```text
GEOSOURCE_API_ORIGIN=https://your-api-domain.example
```

راجع `docs/DEPLOYMENT.md` و`docs/CLOUDFLARE_DEPLOYMENT.md`.

## بنية الملفات الرئيسية

```text
GeoSource/
├── index.html                  # مكتبة المصادر
├── workbench.html              # مساحة عمل المرئيات
├── server.mjs                  # Node web server + local API proxy
├── backend/
│   ├── main.py                 # FastAPI routes and download jobs
│   ├── stac.py                 # Earth Search STAC adapter
│   ├── processing.py           # Rasterio/GDAL AOI clip engine
│   └── config.py
├── assets/
│   ├── app.js / styles.css
│   └── workbench.js / workbench.css
├── functions/api/v1/[[path]].js # Cloudflare API proxy
├── data/                       # catalogue + station reference data
├── tests/                      # API and local raster processing tests
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── docs/
    ├── DATA_WORKBENCH.md
    ├── ARCHITECTURE.md
    ├── API_DESIGN.md
    ├── DEPLOYMENT.md
    └── ...
```

## الترخيص والبيانات

كود المشروع تحت MIT حسب `LICENSE.md`. ذلك لا يعيد ترخيص بيانات Sentinel أو صور الأقمار أو خرائط الجهات الخارجية. راجع شروط مزود البيانات والإسناد المطلوب قبل الاستخدام أو إعادة التوزيع، وسجل المصدر والتاريخ في منتجك النهائي.
