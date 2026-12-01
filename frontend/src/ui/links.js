/* Link builders, using the formats from docs/ONBOARDING.md */
export const callLink = (phone) => `tel:${phone}`;
export const whatsappLink = (phone) => `https://wa.me/${phone.replace(/\D/g, "")}`;
export const navigateLink = (lat, lng) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
