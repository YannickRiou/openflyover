/**
 * Catalogue of open tile sources (no API key). Attribution strings MUST be shown in the UI.
 * Every value was verified empirically (HTTP status, CORS, tile size, max zoom; log in docs/sources.md). All sources
 * send `Access-Control-Allow-Origin`, so no Vite proxy entry is needed today (see TILE_PROXIES in vite.config.ts).
 */
import { t } from '../i18n'
import type { ImagerySource, LonLat, LonLatBounds, TerrainSource, TileKey, TileSourceBase } from '../core/types'
import { FRANCE_OUTLINE, SWITZERLAND_OUTLINE, insideOutline } from '../geo/outlines'

export const TERRAIN_SOURCES: TerrainSource[] = [
  {
    kind: 'terrain',
    id: 'mapterhorn',
    get name() {
      return t('terrain.sources.mapterhorn.name')
    },
    // tiles.json: scheme xyz, encoding "terrarium", tileSize 512, lossless WebP (VP8L).
    urlTemplate: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
    minZoom: 0,
    // Depth depends on the best open DEM available locally: z17 in the Alps (Chamonix z18 -> 404),
    // z16 around New York, z12 only where Copernicus 30 m is the best source (Sahara, Himalaya).
    // A 404 at z > 12 therefore means "no finer data here", not a transient error.
    maxZoom: 17,
    tileSize: 512,
    encoding: 'terrarium',
    get attribution() {
      return t('terrain.sources.mapterhorn.attribution')
    },
  },
  {
    kind: 'terrain',
    id: 'aws-terrarium',
    name: 'AWS Terrain Tiles (Terrarium)',
    // Tilezen Joerd archive hosted by the AWS Open Data programme: PNG RGB 256 px, z0-15 everywhere.
    urlTemplate: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
    minZoom: 0,
    maxZoom: 15,
    tileSize: 256,
    encoding: 'terrarium',
    get attribution() {
      return t('terrain.sources.aws-terrarium.attribution')
    },
  },
]

/** Metropolitan France + Corsica, shared by every IGN Géoplateforme layer (an over-approximation). */
const FRANCE_BOX: LonLatBounds = { west: -5.6, south: 41.2, east: 10.0, north: 51.3 }

export const IMAGERY_SOURCES: ImagerySource[] = [
  {
    kind: 'imagery',
    id: 'ign-ortho',
    outline: FRANCE_OUTLINE,
    name: 'IGN BD ORTHO (France)',
    // Géoplateforme WMTS, TileMatrixSet PM (= Web Mercator, 256 px). The layer is bound to PM_0_19.
    urlTemplate:
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg',
    minZoom: 0,
    maxZoom: 19,
    tileSize: 256,
    get attribution() {
      return t('terrain.sources.ign-ortho.attribution')
    },
    // Bounding box of metropolitan France + Corsica: it OVER-approximates the real coverage
    // (Italy, Switzerland, Belgium... inside the box have no data). Tiles at z <= 12 exist
    // worldwide (low-res global mosaic); from z13 the server answers either 404 or HTTP 200 with
    // a plain WHITE 1.6 KB JPEG (border strip, e.g. Courmayeur, Genève, Basel) outside France.
    // The DROM-COM are not inside this single box.
    coverage: FRANCE_BOX,
  },
  {
    kind: 'imagery',
    id: 'swisstopo',
    outline: SWITZERLAND_OUTLINE,
    get name() {
      return t('terrain.sources.swisstopo.name')
    },
    // RESTful WMTS, TileMatrixSet 3857_20 -> z0-20, JPEG 256 px. HTTP 400 "Tile out of bounds" outside the box.
    urlTemplate: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
    minZoom: 0,
    maxZoom: 20,
    tileSize: 256,
    attribution: '© swisstopo (SWISSIMAGE, OGD)',
    // WGS84BoundingBox of the layer in the EPSG:3857 capabilities. Real tiles are served over the
    // whole box up to z20, but outside Switzerland/Liechtenstein they are a coarser upsampled
    // mosaic (Annecy, Chamonix, Milan, Innsbruck...): fine for a fallback, not for detail.
    coverage: { west: 5.140242, south: 45.398181, east: 11.47757, north: 48.230651 },
  },
  {
    kind: 'imagery',
    id: 'arcgis-world-imagery',
    get name() {
      return t('terrain.sources.arcgis-world-imagery.name')
    },
    // Path order is {z}/{y}/{x} (row before column). 24 LODs are advertised (z0-23) but real
    // imagery stops at z19 almost everywhere; beyond that the server returns HTTP 200 with a 2.5 KB
    // "no data" placeholder instead of 404, so the catalogue caps at 19.
    urlTemplate: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    minZoom: 0,
    maxZoom: 19,
    tileSize: 256,
    // Esri requires "Powered by Esri" plus the data credits (copyrightText of the service).
    attribution: 'Powered by Esri — Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
    // HTTP/1.1 only (checked 2026-11-03): the browser's 6 connections, never more
    maxRequests: 6,
  },
  // --- National aerial photos, never picked automatically (verified 2026-10-15) ---
  {
    kind: 'imagery',
    id: 'basemap-at',
    get name() {
      return t('terrain.sources.basemap-at.name')
    },
    // WMTS REST, layer bmaporthofoto30cm, style normal, TileMatrixSet google3857: path {z}/{y}/{x}, JPEG 256 px.
    // z1-z19 answer 200 (z0 and z20 -> 404). CC BY 4.0 ("Datenquelle: basemap.at", linked to https://basemap.at/).
    urlTemplate: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg',
    minZoom: 1,
    maxZoom: 19,
    tileSize: 256,
    attribution: 'Datenquelle: basemap.at',
    // Austria's box; the border strips answer 200 too (Bavaria, Zugspitze), Italy and France answer 404.
    coverage: { west: 9.5, south: 46.35, east: 17.2, north: 49.02 },
  },
  {
    kind: 'imagery',
    id: 'gsi-photo',
    get name() {
      return t('terrain.sources.gsi-photo.name')
    },
    // XYZ {z}/{x}/{y}, JPEG 256 px, layer « seamlessphoto » (全国最新写真): z2-z18 answer 200 (z0, z1 and z19 -> 404;
    // GSI documents z14-z18 as the photo itself, coarser levels are a compiled mosaic). 404 outside Japan, no blank tile.
    // Public Data License 1.0 (compatible with CC BY 4.0): credit GSI with a link to the tile list.
    urlTemplate: 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',
    minZoom: 2,
    maxZoom: 18,
    tileSize: 256,
    attribution: 'Source: GSI Japan (Geospatial Information Authority of Japan), GSI Tiles',
    // Japan from Yonaguni to Minamitorishima. The GRUS images of Okinotorishima (20°N), which need a credit of their own, are left out.
    coverage: { west: 122.9, south: 24.0, east: 154.0, north: 45.6 },
  },
  {
    kind: 'imagery',
    id: 'usgs-imagery',
    get name() {
      return t('terrain.sources.usgs-imagery.name')
    },
    // ArcGIS cache `USGSImageryOnly` of The National Map, {z}/{y}/{x} (row first), JPEG 256 px: NAIP 1 m over the conterminous
    // States, 10 m SPOT in Alaska, z0-z16 (z17 and above -> 404). Public domain (credit: USGS).
    urlTemplate: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
    minZoom: 0,
    maxZoom: 16,
    tileSize: 256,
    attribution: 'USDA, USGS The National Map: Orthoimagery',
    // The States, Alaska, Hawaii and Puerto Rico in one box: it over-approximates (Canada, Mexico answer with a
    // near-blank 200 tile, which the imagery loader detects and replaces by a coarser one).
    coverage: { west: -171.0, south: 17.5, east: -65.0, north: 72.0 },
  },
  // --- Topographic maps (verified 2026-10-07) ---
  {
    kind: 'imagery',
    id: 'ign-plan',
    outline: FRANCE_OUTLINE,
    map: true,
    get name() {
      return t('terrain.sources.ign-plan.name')
    },
    // Same Géoplateforme WMTS as ign-ortho; PNG RGB 256 px, PM_0_19. z20 -> 404.
    urlTemplate:
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png',
    minZoom: 0,
    maxZoom: 19,
    tileSize: 256,
    get attribution() {
      return t('terrain.sources.ign-plan.attribution')
    },
    // Detailed map over France only: 404 from z13 at Zermatt, 404 everywhere around New York.
    coverage: FRANCE_BOX,
  },
  {
    kind: 'imagery',
    id: 'swisstopo-carte',
    outline: SWITZERLAND_OUTLINE,
    map: true,
    get name() {
      return t('terrain.sources.swisstopo-carte.name')
    },
    // Layer ch.swisstopo.pixelkarte-farbe, TileMatrixSet 3857_19 -> z0-19 (z20 -> 400), JPEG 256 px.
    urlTemplate: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    minZoom: 0,
    maxZoom: 19,
    tileSize: 256,
    attribution: '© swisstopo (carte nationale, OGD)',
    // Same box as SWISSIMAGE. Outside Switzerland plus a border strip the 1:25 000 levels (z >= 16)
    // are a plain WHITE 668 B JPEG (HTTP 200): at Chamonix the map stops at z15.
    coverage: { west: 5.140242, south: 45.398181, east: 11.47757, north: 48.230651 },
  },
  {
    kind: 'imagery',
    id: 'opentopomap',
    map: true,
    get name() {
      return t('terrain.sources.opentopomap.name')
    },
    // PNG 256 px, z0-17. z18 answers 200 with a "max zoom layer = 17" image and no CORS header.
    // Volunteer server: usage in apps is welcome as long as it is not overloaded (no bulk download).
    urlTemplate: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    subdomains: ['a', 'b', 'c'],
    minZoom: 0,
    maxZoom: 17,
    tileSize: 256,
    get attribution() {
      return t('terrain.sources.opentopomap.attribution')
    },
  },
]

export function getTerrainSource(id: string): TerrainSource {
  return TERRAIN_SOURCES.find((s) => s.id === id) ?? TERRAIN_SOURCES[0]
}

/** Groups of the imagery picker: photos, then maps, each the regional sources first; then the ones that miss the place. */
export interface ImageryGroup {
  kind: 'photos' | 'maps' | 'elsewhere'
  sources: ImagerySource[]
}

/**
 * The imagery sources grouped for the picker: the aerial photos and the maps that cover `at` (the centre of the track;
 * every source without a track; inside its `outline` when it has one), regional ones before the worldwide ones,
 * catalogue order otherwise; then the regional sources that do not cover it (swisstopo shows nothing in France). Empty groups are left out.
 */
export function groupImagerySources(at?: LonLat, sources: readonly ImagerySource[] = IMAGERY_SOURCES): ImageryGroup[] {
  const covers = (s: ImagerySource) => !at || (sourceCovers(s, at) && (!s.outline || insideOutline(at, s.outline)))
  const regionalFirst = (list: ImagerySource[]) => [...list.filter((s) => s.coverage), ...list.filter((s) => !s.coverage)]
  const groups: ImageryGroup[] = [
    { kind: 'photos', sources: regionalFirst(sources.filter((s) => !s.map && covers(s))) },
    { kind: 'maps', sources: regionalFirst(sources.filter((s) => s.map && covers(s))) },
    { kind: 'elsewhere', sources: sources.filter((s) => !covers(s)) },
  ]
  return groups.filter((g) => g.sources.length > 0)
}

/**
 * The aerial photos to start with for a track around `at`: IGN in France, swisstopo in Switzerland (the sources whose
 * `outline` says where they really have photos: a `coverage` box alone answers blank tiles past the border), else the
 * worldwide one.
 */
export function defaultImageryFor(at: LonLat): string {
  const photos = IMAGERY_SOURCES.filter((s) => !s.map)
  const national = photos.find((s) => s.outline && insideOutline(at, s.outline))
  return (national ?? photos.find((s) => !s.coverage) ?? photos[0]).id
}

export function getImagerySource(id: string): ImagerySource {
  return IMAGERY_SOURCES.find((s) => s.id === id) ?? IMAGERY_SOURCES[0]
}

/**
 * Expand {z} {x} {y} {-y} {s} in the template. {-y} is the TMS row (y = 0 at the south edge).
 * {s} is chosen deterministically from the key so the same tile always maps to the same URL
 * (the fetcher de-duplicates and caches by URL).
 */
/** Host of a tile URL (or of a source's template); the proxy path (`/tiles/<source>`) of a source served without CORS. */
export function hostOf(url: string): string {
  return /^https?:\/\/([^/]+)/.exec(url)?.[1] ?? (url.split('/').slice(0, 3).join('/') || url)
}

/**
 * Most requests at once to the server of `url`: `maxRequests` of the source it belongs to, no limit otherwise. `extra`:
 * sources built at run time, on a server of their own (the dated photos, `datedImagerySource`).
 */
export function maxRequestsFor(url: string, extra: readonly TileSourceBase[] = []): number {
  const host = hostOf(url)
  const source = [...extra, ...TERRAIN_SOURCES, ...IMAGERY_SOURCES].find((s) => s.maxRequests !== undefined && hostOf(s.urlTemplate) === host)
  return source?.maxRequests ?? Infinity
}

export function buildTileUrl(source: TileSourceBase, key: TileKey): string {
  // 2 ** z rather than 1 << z: the shift wraps to 32 bits (negative at z = 31).
  const flippedY = 2 ** key.z - 1 - key.y
  let url = source.urlTemplate
    .replaceAll('{z}', String(key.z))
    .replaceAll('{x}', String(key.x))
    .replaceAll('{-y}', String(flippedY))
    .replaceAll('{y}', String(key.y))
  if (source.subdomains && source.subdomains.length > 0) {
    const s = source.subdomains[(key.x + key.y) % source.subdomains.length]
    url = url.replaceAll('{s}', s)
  }
  return url
}

/**
 * True when the source's declared coverage box contains the whole `area` (a lon/lat box or a
 * single point). A source without `coverage` is worldwide. Edge-inclusive; no antimeridian handling.
 * `coverage` is a single bounding box, so it can over-approximate (IGN's box includes a strip of
 * Italy/Switzerland with no data): a `true` here means "worth trying", a `false` means "do not bother".
 */
export function sourceCovers(source: TileSourceBase, area: LonLatBounds | LonLat): boolean {
  const c = source.coverage
  if (!c) return true
  const box: LonLatBounds =
    'west' in area ? area : { west: area.lon, east: area.lon, south: area.lat, north: area.lat }
  return box.west >= c.west && box.east <= c.east && box.south >= c.south && box.north <= c.north
}
