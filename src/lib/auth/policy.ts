/** Pure sign-in rules and profile mapping. No Auth.js imports, so they are unit-testable. */

type AccountLike = { provider?: string } | null | undefined;
type ProfileLike = { email_verified?: unknown } | null | undefined;

/** Only Google accounts with a verified email may sign in. */
export function isAllowedSignIn(account: AccountLike, profile: ProfileLike): boolean {
  return account?.provider === "google" && profile?.email_verified === true;
}

export type GoogleProfileInput = {
  sub: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

export type MappedGoogleUser = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
};

/** Maps a Google profile to the Auth.js user. The email is stored in lowercase. */
export function mapGoogleProfile(profile: GoogleProfileInput): MappedGoogleUser {
  return {
    id: profile.sub,
    email: profile.email.toLowerCase(),
    name: profile.name ?? null,
    image: profile.picture ?? null,
  };
}
