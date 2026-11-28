// North-up crops from Esri World Imagery, centred on the survey sites.
import latKrabang from "./aerial/lat-krabang.jpg";
import onNut from "./aerial/on-nut.jpg";
import bangKhunThian from "./aerial/bang-khun-thian.jpg";
import ramaI from "./aerial/rama-i.jpg";

const images: Record<string, string> = {
  "Lat Krabang meadow": latKrabang,
  "Sukhumvit Rd, On Nut": onNut,
  "Southern parcel, Bang Khun Thian": bangKhunThian,
  "Rama I Road, Siam": ramaI,
};

export const siteAerial = (site: string) => images[site];
