// Between site coordinates (metres, x east and y north of the origin) and latitude and longitude.
// The site is a few kilometres across, so a flat map is accurate enough.

export function buildGeography(origin) {
  if (!origin) return null;
  const { lat, lon, metresPerDegree: [east, north] } = origin;
  return {
    toSite: (latitude, longitude) => [(longitude - lon) * east, (latitude - lat) * north],
    toMap: (x, y) => ({ lat: lat + y / north, lon: lon + x / east })
  };
}
