import "server-only";

/** Address for buyers' questions, shown on the public pages. Null until the site's owner sets one. */
export const contactEmail = () => {
  const email = process.env.CONTACT_EMAIL?.trim();
  return email && /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(email) ? email : null;
};
