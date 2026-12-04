import { createRemoteJWKSet, jwtVerify } from "jose";
export interface VerifiedIdentity { subject: string }
export type TokenVerifier = (token: string) => Promise<VerifiedIdentity>;
export function createOidcTokenVerifier(config: { issuer: string; audience: string; jwksUrl: string }): TokenVerifier {
 const jwks = createRemoteJWKSet(new URL(config.jwksUrl));
 return async (token) => {
  const { payload } = await jwtVerify(token, jwks, { issuer: config.issuer, audience: config.audience, requiredClaims: ["sub","exp","iat"] });
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Token subject missing");
  return { subject: payload.sub };
 };
}
export function createBearerAuthenticator(verify: TokenVerifier) {
 return async (authorization: string | undefined): Promise<VerifiedIdentity> => {
  if (!authorization?.startsWith("Bearer ")) throw new Error("Bearer token required");
  const token = authorization.slice(7).trim();
  if (!token || token.length > 16384) throw new Error("Invalid bearer token");
  return verify(token);
 };
}
