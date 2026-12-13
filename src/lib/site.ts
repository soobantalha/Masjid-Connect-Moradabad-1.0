export const SITE_CONTACT = {
  company: "Masjid Connect",
  developedBy: "Built for the community",
  email: "soobantalhatechnologies@gmail.com",
  website: "https://masjidconnectmbd.vercel.app",
  websiteLabel: "masjidconnectmbd.vercel.app",
} as const;

export const FOUNDER = {
  name: "Sooban Talha",
  role: "Founder",
  company: "Sooban Talha Technologies",
  product: "Masjid Connect Moradabad",
  companyWebsite: "https://soobantalhatech.xyz",
} as const;

/**
 * OVT means the mosque's official public contact. It is deliberately sourced
 * from the explicitly public name/phone fields, never from the private manager
 * or mosque-office numbers.
 */
export const OFFICIAL_PUBLIC_CONTACT_LABEL = "Official public contact (OVT)";