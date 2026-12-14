// Fallback About-page content. The live copy is edited in Admin → Site Settings and
// served from /site-settings/about; this is what shows until that loads or if it fails.
export const ABOUT_DEFAULTS = {
  hero: {
    eyebrow: 'About ANR Hospital Garments',
    title: 'We are in the Healthcare Industry Since 2019.',
    text: 'Based in Bengaluru, Karnataka. We are specialized in all kinds of Medical Uniforms.\n\nWe manufacture Medical Uniforms and supply directly to Hospitals – Doctors, Nurses & Staff, Medical Colleges, Clinics & Laboratories.',
    imageUrl: '',
    tags: [
      { kicker: 'We are', title: 'Manufacturers', foot: 'Cutting, Stitching, Logo & Name Embroidering at In-house.' },
      { kicker: 'We supply', title: 'Hospitals, Medical Colleges, Clinics, Laboratories', foot: 'One set or a full department' },
      { kicker: 'Based in', title: 'Bengaluru, Karnataka', foot: 'Dispatch across India' },
    ],
  },
  who: {
    eyebrow: 'Who we are',
    title: 'ANR Hospital Garments that only does Hospital Uniforms',
    text: 'In recent times, hospitals in India are growing faster than ever before. Now-a-days, healthcare professionals have been dramatically changing towards hygiene standards, professional identity and comfortable clinical performance.\n\nHence, for the above requirements, medical uniforms have become very vital and are most widely used in Indian hospitals today.\n\nANR Hospital Garments is specialized in medical uniforms and offers:',
    imageUrl: '',
    whatWeMakeTitle: 'What we make',
    whatWeMakeItems: [
      { name: 'Scrub Suits', href: '/products?category=scrub-suits' },
      { name: 'Lab Coats & Aprons', href: '/products?category=lab-coats' },
      { name: 'Underscrubs', href: '/products?category=underscrubs' },
      { name: 'Patient Gowns', href: '/products?category=patient-gowns' },
      { name: 'Patient Wear Sets', href: '/products?category=patient-wear' },
      { name: 'Scrub Caps', href: '/products/scrub-caps' },
    ],
    pillars: [
      { title: 'Quality', sub: 'Premium Fabric & Finish', icon: 'shield' },
      { title: 'Craftsmanship', sub: 'Precision in Every Stitch', icon: 'scissors' },
      { title: 'Reliability', sub: 'On-Time & Consistent Supply', icon: 'truck' },
      { title: 'Healthcare Focus', sub: 'Designed for Better Care', icon: 'heart' },
    ],
  },
  fabrics: {
    eyebrow: 'Fabric',
    title: 'Fabric plays a vital role in Hospital Uniforms because this has a direct impact on Comfort, Durability, Hygiene, Professional Identity & Cost of Ownership',
    text: 'Here is the precise quality of fabrics that are used in Indian Hospitals.',
    list: [
      'Poly-Cotton (PC)',
      'Poly-Viscose (PV)',
      'Cotton Spandex',
      'Colour Lock Technology',
      '3X Cooling',
      'Yarn Dyed',
      'Italian Feel',
      'Anti-Bacterial Fabric',
      'Water Repellent Finish',
      '4-Way Stretch',
      'Spun Shades Threads',
    ],
  },
  mission: 'To provide hospital uniforms that protect and maintain professional identity, comfortable hygiene standards at an affordable price.',
  missionTitle: 'Our mission',
  valuesTitle: 'What we stand for',
  values: [
    'Comfort through long shifts',
    'Durable stitching',
    'Consistent sizing',
    'Honest pricing',
    'Patient dignity',
    'On-time dispatch',
  ],
  missionImages: { main: '', accent: '' },
  contact: {
    eyebrow: 'Bulk and individual orders',
    title: 'Talk to the people who make it',
    text: 'Tell us what your team wears, how many sets you need, and whether you want names or a hospital logo embroidered. We reply with sizes, pricing and a dispatch date.',
    button: 'Contact us',
    to: '/contact',
  },
  office: {
    label: 'Manufacturing & office',
    address: [
      'No. 1205, 12th Cross, 2nd Phase, 1st Stage,',
      'Banashankari, Girinagar, Bengaluru 560085',
    ],
    phone: '9986044574',
    email: 'anr20072010@gmail.com',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=No+1205+12th+Cross+2nd+Phase+1st+Stage+Banashankari+Girinagar+Bengaluru+560085',
  },
};

export default ABOUT_DEFAULTS;
