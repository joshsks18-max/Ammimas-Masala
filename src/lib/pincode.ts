/**
 * Offline Indian PIN code → region lookup (India Post postal circles by prefix).
 * Used to validate format, derive the state shown to the customer, and select a delivery zone.
 * Prefix rules are checked longest-first, so 3-digit exceptions override 2-digit circles.
 */
const PREFIX_REGIONS: Record<string, string> = {
  "11": "Delhi", "12": "Haryana", "13": "Haryana", "14": "Punjab", "15": "Punjab", "160": "Chandigarh",
  "16": "Punjab", "17": "Himachal Pradesh", "18": "Jammu & Kashmir", "19": "Jammu & Kashmir", "194": "Ladakh",
  "20": "Uttar Pradesh", "21": "Uttar Pradesh", "22": "Uttar Pradesh", "23": "Uttar Pradesh", "24": "Uttar Pradesh",
  "246": "Uttarakhand", "247": "Uttarakhand", "248": "Uttarakhand", "249": "Uttarakhand", "262": "Uttarakhand", "263": "Uttarakhand",
  "25": "Uttar Pradesh", "26": "Uttar Pradesh", "27": "Uttar Pradesh", "28": "Uttar Pradesh",
  "30": "Rajasthan", "31": "Rajasthan", "32": "Rajasthan", "33": "Rajasthan", "34": "Rajasthan",
  "36": "Gujarat", "37": "Gujarat", "38": "Gujarat", "39": "Gujarat", "396": "Gujarat / Dadra & Nagar Haveli and Daman & Diu",
  "40": "Maharashtra", "403": "Goa", "41": "Maharashtra", "42": "Maharashtra", "43": "Maharashtra", "44": "Maharashtra",
  "45": "Madhya Pradesh", "46": "Madhya Pradesh", "47": "Madhya Pradesh", "48": "Madhya Pradesh", "49": "Chhattisgarh",
  "50": "Telangana", "51": "Andhra Pradesh", "52": "Andhra Pradesh", "53": "Andhra Pradesh",
  "56": "Karnataka", "57": "Karnataka", "58": "Karnataka", "59": "Karnataka",
  "60": "Tamil Nadu", "605": "Puducherry / Tamil Nadu", "61": "Tamil Nadu", "62": "Tamil Nadu", "63": "Tamil Nadu", "64": "Tamil Nadu",
  "67": "Kerala", "68": "Kerala", "682": "Kerala / Lakshadweep", "69": "Kerala",
  "70": "West Bengal", "71": "West Bengal", "72": "West Bengal", "73": "West Bengal", "737": "Sikkim", "74": "West Bengal",
  "744": "Andaman & Nicobar Islands",
  "75": "Odisha", "76": "Odisha", "77": "Odisha", "78": "Assam",
  "790": "Arunachal Pradesh", "791": "Arunachal Pradesh", "792": "Arunachal Pradesh", "793": "Meghalaya", "794": "Meghalaya",
  "795": "Manipur", "796": "Mizoram", "797": "Nagaland", "798": "Nagaland", "799": "Tripura",
  "80": "Bihar", "81": "Bihar / Jharkhand", "82": "Jharkhand", "83": "Jharkhand", "84": "Bihar", "85": "Bihar",
};

export type PincodeResult =
  | { ok: true; pincode: string; region: string }
  | { ok: false; error: string };

export function lookupPincode(raw: string): PincodeResult {
  const pincode = raw.replace(/\s+/g, "");
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return { ok: false, error: "Enter a valid 6-digit Indian PIN code." };
  if (pincode.startsWith("9")) {
    return { ok: false, error: "Army/Field Post Office PIN codes (starting with 9) can't be served by courier. Please use a civilian address." };
  }
  const region = PREFIX_REGIONS[pincode.slice(0, 3)] ?? PREFIX_REGIONS[pincode.slice(0, 2)];
  if (!region) return { ok: false, error: "We couldn't recognise this PIN code. Please check it." };
  return { ok: true, pincode, region };
}

export function matchesPrefix(pincode: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pincode.startsWith(p));
}
