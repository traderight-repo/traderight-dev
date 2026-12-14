// Its own module so client components can import it without pulling in the locality data behind lib/member.
export const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;
export type State = (typeof STATES)[number];
