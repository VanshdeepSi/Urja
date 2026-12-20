export type Role = 'fan' | 'volunteer' | 'organiser' | 'admin'
export interface SessionUser { id: string; email: string; name: string; role: Role }

export interface Bindings {
  DB: D1Database
  ENVIRONMENT: 'development' | 'staging' | 'production' | 'preview'
  ALLOWED_ORIGINS: string        // comma-separated
  GOOGLE_CLIENT_IDS: string      // comma-separated: web, Android and iOS OAuth client ids
  SESSION_SECRET: string         // secret (wrangler secret put SESSION_SECRET)
}
export type AppEnv = { Bindings: Bindings; Variables: { user: SessionUser } }
